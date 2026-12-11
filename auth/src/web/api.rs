//! JSON API for the web app: the signed-in user's profile (`/api/me`), user management for
//! superadmins (`/api/users`) and the account directory (`/api/directory`, any signed-in user,
//! used to pick accounts when sharing a folder).
//!
//! Profile data lives in the schema fields `display_name`, `is_admin` and `can_upload`; a field
//! missing from the config schema is reported with its neutral value and never written.
//!
//! Writes need `X-PsyRev: 1` and a JSON body: a cross-site form can set neither, so together with
//! the Origin check this replaces the form pages' CSRF handling. Errors are `{"error": "<code>"}`.

use std::collections::BTreeMap;

use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::auth;
use crate::token;
use crate::cel;
use crate::state::{User, UserDb};

use super::helpers::{authed_claims, cookie_header, csrf_origin_ok, ensure_db_fresh};
use super::views::{eval_jwt_claims, is_superadmin};
use super::{AppState, Handler};

const F_NAME: &str = "display_name";
const F_ADMIN: &str = "is_admin";
const F_UPLOAD: &str = "can_upload";

fn err(status: StatusCode, code: &str) -> Response {
    (status, Json(json!({ "error": code }))).into_response()
}

/// Display names end up in a response header (X-Remote-User-Name): no control characters.
fn name_ok(name: &str) -> bool {
    !name.chars().any(char::is_control)
}

/// A new session cookie for `username`, bound to the current password fingerprint. Changing a
/// password revokes older sessions; the session that made the change gets this one instead.
async fn fresh_session_cookie(state: &AppState, username: &str) -> Result<header::HeaderValue, super::AppError> {
    let (pwd_fp, extra) = {
        let db = state.db.read().await;
        let user = db.users.get(username);
        (user.and_then(|u| u.pwd_fp.clone()), eval_jwt_claims(state, user, username)?)
    };
    let claims = token::new_session_claims(
        username,
        vec!["pw".into()],
        pwd_fp,
        extra,
        token::now(),
        state.cfg.session_idle_hours,
    );
    let jwt = token::mint_jwt(&claims, &state.keys)?;
    Ok(cookie_header(&jwt, &state.cfg)?)
}

fn ok(v: Value) -> Response {
    (StatusCode::OK, Json(v)).into_response()
}

/// Signed-in username, or the 401 response.
async fn signed_in(state: &AppState, headers: &HeaderMap) -> Result<String, Response> {
    ensure_db_fresh(state).await.map_err(IntoResponse::into_response)?;
    authed_claims(headers, state)
        .await
        .map(|c| c.sub)
        .ok_or_else(|| err(StatusCode::UNAUTHORIZED, "unauthorized"))
}

async fn signed_in_admin(state: &AppState, headers: &HeaderMap) -> Result<String, Response> {
    let me = signed_in(state, headers).await?;
    let db = state.db.read().await;
    if is_superadmin(state, db.users.get(&me), &me) {
        Ok(me)
    } else {
        Err(err(StatusCode::FORBIDDEN, "forbidden"))
    }
}

/// App header + same origin, required on every write.
fn write_guard(headers: &HeaderMap) -> Result<(), Response> {
    let app = headers.get("x-psyrev").and_then(|v| v.to_str().ok()) == Some("1");
    if app && csrf_origin_ok(headers) {
        Ok(())
    } else {
        Err(err(StatusCode::FORBIDDEN, "forbidden"))
    }
}

/// Parse a JSON body; anything but `application/json` is refused.
fn json_body<T: DeserializeOwned>(headers: &HeaderMap, body: &Bytes) -> Result<T, Response> {
    let is_json = headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|ct| ct.split(';').next().unwrap_or("").trim().eq_ignore_ascii_case("application/json"));
    if !is_json {
        return Err(err(StatusCode::UNSUPPORTED_MEDIA_TYPE, "forbidden"));
    }
    serde_json::from_slice(body).map_err(|_| err(StatusCode::BAD_REQUEST, "bad_request"))
}

fn field_str(u: &User, name: &str) -> String {
    u.fields.get(name).and_then(|v| v.as_str()).unwrap_or("").to_string()
}

fn field_bool(u: &User, name: &str, fallback: bool) -> bool {
    u.fields.get(name).and_then(|v| v.as_bool()).unwrap_or(fallback)
}

fn display_name(u: &User, username: &str) -> String {
    let n = field_str(u, F_NAME);
    if n.is_empty() { username.to_string() } else { n }
}

/// Whether the superadmin expression holds for `username` with the given field values.
fn admin_with(state: &AppState, fields: &BTreeMap<String, toml::Value>, username: &str) -> bool {
    cel::context(fields, username)
        .map(|ctx| cel::eval_bool(&state.compiled.superadmin, &ctx))
        .unwrap_or(false)
}

/// Admin by configuration (e.g. by username) rather than by the field: the app can't revoke it.
fn admin_locked(state: &AppState, u: &User, username: &str) -> bool {
    let mut f = u.fields.clone();
    f.insert(F_ADMIN.into(), toml::Value::Boolean(false));
    admin_with(state, &f, username)
}

fn user_json(state: &AppState, u: &User, username: &str) -> Value {
    json!({
        "username": username,
        "display_name": field_str(u, F_NAME),
        "is_admin": is_superadmin(state, Some(u), username),
        "is_admin_locked": admin_locked(state, u, username),
        "can_upload": field_bool(u, F_UPLOAD, true),
    })
}

/// Only schema fields are written; others are ignored.
fn schema_fields(state: &AppState, pairs: Vec<(&str, toml::Value)>) -> BTreeMap<String, toml::Value> {
    pairs
        .into_iter()
        .filter(|(k, _)| state.cfg.fields.contains_key(*k))
        .map(|(k, v)| (k.to_string(), v))
        .collect()
}

fn password_ok(state: &AppState, pw: &str) -> bool {
    pw.chars().count() >= state.cfg.min_password_len
}

// ---- /api/me ----

pub(super) async fn me_get(State(state): State<AppState>, headers: HeaderMap) -> Handler {
    let me = match signed_in(&state, &headers).await {
        Ok(me) => me,
        Err(r) => return Ok(r),
    };
    let db = state.db.read().await;
    let Some(u) = db.users.get(&me) else {
        return Ok(err(StatusCode::UNAUTHORIZED, "unauthorized"));
    };
    Ok(ok(json!({
        "username": me,
        "display_name": field_str(u, F_NAME),
        "is_admin": is_superadmin(&state, Some(u), &me),
        "can_upload": field_bool(u, F_UPLOAD, true),
    })))
}

#[derive(Deserialize)]
pub(super) struct MePatch {
    display_name: Option<String>,
    old_password: Option<String>,
    new_password: Option<String>,
}

pub(super) async fn me_patch(State(state): State<AppState>, headers: HeaderMap, body: Bytes) -> Handler {
    let me = match signed_in(&state, &headers).await {
        Ok(me) => me,
        Err(r) => return Ok(r),
    };
    if let Err(r) = write_guard(&headers) {
        return Ok(r);
    }
    let req: MePatch = match json_body(&headers, &body) {
        Ok(v) => v,
        Err(r) => return Ok(r),
    };
    if req.display_name.as_deref().is_some_and(|n| !name_ok(n)) {
        return Ok(err(StatusCode::BAD_REQUEST, "bad_request"));
    }
    let mut new_cookie = None;

    if let Some(new_pw) = req.new_password.as_deref().filter(|s| !s.is_empty()) {
        let current = state.db.read().await.users.get(&me).and_then(|u| u.hash.clone());
        let old = req.old_password.clone().unwrap_or_default();
        let old_ok = match current {
            Some(h) => auth::verify_password_blocking(old, h).await,
            None => false,
        };
        if !old_ok {
            return Ok(err(StatusCode::BAD_REQUEST, "wrong_password"));
        }
        if !password_ok(&state, new_pw) {
            return Ok(err(StatusCode::BAD_REQUEST, "weak_password"));
        }
        let hash = auth::hash_password_blocking(new_pw.to_string(), state.cfg.password_hash).await?;
        state.db.write().await.write_password(&me, &hash)?;
        state.cache.clear(); // in-process writes don't bump mtime-based cache invalidation
        new_cookie = Some(fresh_session_cookie(&state, &me).await?);
    }

    if let Some(name) = req.display_name {
        let fields = schema_fields(&state, vec![(F_NAME, toml::Value::String(name.trim().to_string()))]);
        if !fields.is_empty() {
            state.db.write().await.write_fields(&me, &fields)?;
        }
    }
    let db = state.db.read().await;
    let u = db.users.get(&me).expect("signed-in user exists");
    let mut resp = ok(user_json(&state, u, &me));
    if let Some(c) = new_cookie {
        resp.headers_mut().insert(header::SET_COOKIE, c);
    }
    Ok(resp)
}

// ---- /api/directory ----

pub(super) async fn directory(State(state): State<AppState>, headers: HeaderMap) -> Handler {
    if let Err(r) = signed_in(&state, &headers).await {
        return Ok(r);
    }
    let db = state.db.read().await;
    let list: Vec<Value> = db
        .users
        .iter()
        .filter(|(_, u)| u.hash.is_some())
        .map(|(name, u)| json!({ "username": name, "display_name": display_name(u, name) }))
        .collect();
    Ok(ok(Value::Array(list)))
}

// ---- /api/users (superadmins) ----

pub(super) async fn users_list(State(state): State<AppState>, headers: HeaderMap) -> Handler {
    if let Err(r) = signed_in_admin(&state, &headers).await {
        return Ok(r);
    }
    let db = state.db.read().await;
    let list: Vec<Value> = db
        .users
        .iter()
        .filter(|(_, u)| u.hash.is_some())
        .map(|(name, u)| user_json(&state, u, name))
        .collect();
    Ok(ok(Value::Array(list)))
}

#[derive(Deserialize)]
pub(super) struct UserCreate {
    username: String,
    password: String,
    display_name: Option<String>,
    is_admin: Option<bool>,
    can_upload: Option<bool>,
}

pub(super) async fn users_create(State(state): State<AppState>, headers: HeaderMap, body: Bytes) -> Handler {
    if let Err(r) = signed_in_admin(&state, &headers).await {
        return Ok(r);
    }
    if let Err(r) = write_guard(&headers) {
        return Ok(r);
    }
    let req: UserCreate = match json_body(&headers, &body) {
        Ok(v) => v,
        Err(r) => return Ok(r),
    };
    let username = req.username.trim().to_string();
    if !UserDb::valid_username(&username) {
        return Ok(err(StatusCode::BAD_REQUEST, "invalid_username"));
    }
    if state.db.read().await.users.get(&username).is_some_and(|u| u.hash.is_some()) {
        return Ok(err(StatusCode::CONFLICT, "exists"));
    }
    if !password_ok(&state, &req.password) {
        return Ok(err(StatusCode::BAD_REQUEST, "weak_password"));
    }
    let hash = auth::hash_password_blocking(req.password, state.cfg.password_hash).await?;
    let mut pairs = Vec::new();
    if let Some(n) = req.display_name {
        if !name_ok(&n) {
            return Ok(err(StatusCode::BAD_REQUEST, "bad_request"));
        }
        pairs.push((F_NAME, toml::Value::String(n.trim().to_string())));
    }
    if let Some(a) = req.is_admin {
        pairs.push((F_ADMIN, toml::Value::Boolean(a)));
    }
    if let Some(c) = req.can_upload {
        pairs.push((F_UPLOAD, toml::Value::Boolean(c)));
    }
    let fields = schema_fields(&state, pairs);
    {
        let mut db = state.db.write().await;
        db.write_password(&username, &hash)?;
        if !fields.is_empty() {
            db.write_fields(&username, &fields)?;
        }
    }
    state.cache.clear();
    let db = state.db.read().await;
    let u = db.users.get(&username).expect("just created");
    Ok((StatusCode::CREATED, Json(user_json(&state, u, &username))).into_response())
}

#[derive(Deserialize)]
pub(super) struct UserPatch {
    display_name: Option<String>,
    is_admin: Option<bool>,
    can_upload: Option<bool>,
    password: Option<String>,
}

pub(super) async fn users_patch(
    State(state): State<AppState>,
    Path(username): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> Handler {
    let me = match signed_in_admin(&state, &headers).await {
        Ok(me) => me,
        Err(r) => return Ok(r),
    };
    if let Err(r) = write_guard(&headers) {
        return Ok(r);
    }
    let mut new_cookie = None;
    let req: UserPatch = match json_body(&headers, &body) {
        Ok(v) => v,
        Err(r) => return Ok(r),
    };

    let mut pairs = Vec::new();
    if let Some(n) = req.display_name {
        if !name_ok(&n) {
            return Ok(err(StatusCode::BAD_REQUEST, "bad_request"));
        }
        pairs.push((F_NAME, toml::Value::String(n.trim().to_string())));
    }
    if let Some(a) = req.is_admin {
        pairs.push((F_ADMIN, toml::Value::Boolean(a)));
    }
    if let Some(c) = req.can_upload {
        pairs.push((F_UPLOAD, toml::Value::Boolean(c)));
    }
    let fields = schema_fields(&state, pairs);

    {
        let db = state.db.read().await;
        let Some(target) = db.users.get(&username).filter(|u| u.hash.is_some()) else {
            return Ok(err(StatusCode::NOT_FOUND, "not_found"));
        };
        // Never leave the instance without an admin
        if req.is_admin == Some(false) {
            let mut after = target.fields.clone();
            after.extend(fields.clone());
            let others = db
                .users
                .iter()
                .filter(|(n, u)| *n != &username && u.hash.is_some())
                .any(|(n, u)| is_superadmin(&state, Some(u), n));
            if !others && !admin_with(&state, &after, &username) {
                return Ok(err(StatusCode::CONFLICT, "last_admin"));
            }
        }
    }
    if let Some(pw) = req.password.as_deref().filter(|s| !s.is_empty()) {
        if !password_ok(&state, pw) {
            return Ok(err(StatusCode::BAD_REQUEST, "weak_password"));
        }
        let hash = auth::hash_password_blocking(pw.to_string(), state.cfg.password_hash).await?;
        state.db.write().await.write_password(&username, &hash)?;
        state.cache.clear();
        if username == me {
            new_cookie = Some(fresh_session_cookie(&state, &me).await?);
        }
    }
    if !fields.is_empty() {
        state.db.write().await.write_fields(&username, &fields)?;
    }
    let db = state.db.read().await;
    let u = db.users.get(&username).expect("checked above");
    let mut resp = ok(user_json(&state, u, &username));
    if let Some(c) = new_cookie {
        resp.headers_mut().insert(header::SET_COOKIE, c);
    }
    Ok(resp)
}

pub(super) async fn users_delete(
    State(state): State<AppState>,
    Path(username): Path<String>,
    headers: HeaderMap,
) -> Handler {
    let me = match signed_in_admin(&state, &headers).await {
        Ok(me) => me,
        Err(r) => return Ok(r),
    };
    if let Err(r) = write_guard(&headers) {
        return Ok(r);
    }
    if username == me {
        return Ok(err(StatusCode::CONFLICT, "self_delete"));
    }
    if !state.db.read().await.users.get(&username).is_some_and(|u| u.hash.is_some()) {
        return Ok(err(StatusCode::NOT_FOUND, "not_found"));
    }
    state.db.write().await.delete_user(&username)?;
    state.cache.clear();
    Ok(ok(json!({ "deleted": username })))
}
