//! JSON API used by the web app: own profile (/api/me), user management for admins
//! (/api/users), and the account directory (/api/directory).

mod common;

use common::{PW, client, spawn};
use serde_json::{Value, json};

fn login(srv: &common::Server, user: &str, pw: &str) -> reqwest::blocking::Client {
    let c = client();
    let r = c
        .post(format!("{}/login", srv.base))
        .form(&[("username", user), ("password", pw)])
        .send()
        .unwrap();
    assert!(r.status().is_redirection() || r.status().is_success(), "login {user}: {}", r.status());
    c
}

fn send(c: &reqwest::blocking::Client, method: &str, url: String, body: Option<Value>) -> (u16, Value) {
    let m = reqwest::Method::from_bytes(method.as_bytes()).unwrap();
    let mut rb = c.request(m, url).header("X-PsyRev", "1");
    if let Some(b) = body {
        rb = rb.json(&b);
    }
    let r = rb.send().unwrap();
    let status = r.status().as_u16();
    let text = r.text().unwrap();
    (status, serde_json::from_str(&text).unwrap_or(Value::Null))
}

#[test]
fn me_returns_profile_and_requires_login() {
    let srv = spawn("[users.bob]\ndisplay_name = \"Bob B\"\ncan_upload = false\n");
    let anon = client();
    assert_eq!(anon.get(format!("{}/api/me", srv.base)).send().unwrap().status(), 401);

    let bob = login(&srv, "bob", PW);
    let (s, me) = send(&bob, "GET", format!("{}/api/me", srv.base), None);
    assert_eq!(s, 200);
    assert_eq!(me, json!({"username": "bob", "display_name": "Bob B", "is_admin": false, "can_upload": false}));
}

#[test]
fn me_update_name_and_password() {
    let srv = spawn("");
    let bob = login(&srv, "bob", PW);
    let (s, _) = send(&bob, "PATCH", format!("{}/api/me", srv.base), Some(json!({"display_name": "Bobby"})));
    assert_eq!(s, 200);
    let (_, me) = send(&bob, "GET", format!("{}/api/me", srv.base), None);
    assert_eq!(me["display_name"], "Bobby");

    let (s, e) = send(&bob, "PATCH", format!("{}/api/me", srv.base),
        Some(json!({"old_password": "wrong-one", "new_password": "newpassword1"})));
    assert_eq!((s, e["error"].as_str()), (400, Some("wrong_password")));

    let (s, e) = send(&bob, "PATCH", format!("{}/api/me", srv.base),
        Some(json!({"old_password": PW, "new_password": "short"})));
    assert_eq!((s, e["error"].as_str()), (400, Some("weak_password")));

    let (s, _) = send(&bob, "PATCH", format!("{}/api/me", srv.base),
        Some(json!({"old_password": PW, "new_password": "newpassword1"})));
    assert_eq!(s, 200);
    // The session that changed the password stays signed in
    let (s, _) = send(&bob, "GET", format!("{}/api/me", srv.base), None);
    assert_eq!(s, 200, "own session survives the password change");
    login(&srv, "bob", "newpassword1");
}

#[test]
fn display_name_rejects_control_characters() {
    let srv = spawn("");
    let admin = login(&srv, "admin", PW);
    let (s, e) = send(&admin, "PATCH", format!("{}/api/me", srv.base),
        Some(json!({"display_name": "a\u{1}b"})));
    assert_eq!((s, e["error"].as_str()), (400, Some("bad_request")));
    let (s, e) = send(&admin, "POST", format!("{}/api/users", srv.base),
        Some(json!({"username": "carol", "password": "longpassword1", "display_name": "x\ny"})));
    assert_eq!((s, e["error"].as_str()), (400, Some("bad_request")));
    let (s, _) = send(&admin, "PATCH", format!("{}/api/me", srv.base),
        Some(json!({"display_name": "Jörg Ünal"})));
    assert_eq!(s, 200, "umlauts stay allowed");
    let (s, _) = send(&admin, "GET", format!("{}/auth", srv.base), None);
    assert_eq!(s, 200);
}

#[test]
fn writes_need_the_app_header_and_json() {
    let srv = spawn("");
    let admin = login(&srv, "admin", PW);
    // No X-PsyRev header: refused even with a valid session (blocks cross-site form posts)
    let r = admin
        .post(format!("{}/api/users", srv.base))
        .json(&json!({"username": "carol", "password": "carolpassword"}))
        .send()
        .unwrap();
    assert_eq!(r.status(), 403);
    // Header but form body instead of JSON
    let r = admin
        .post(format!("{}/api/users", srv.base))
        .header("X-PsyRev", "1")
        .form(&[("username", "carol"), ("password", "carolpassword")])
        .send()
        .unwrap();
    assert!(r.status() == 403 || r.status() == 415, "form body: {}", r.status());
    let (_, users) = send(&admin, "GET", format!("{}/api/users", srv.base), None);
    assert!(users.as_array().unwrap().iter().all(|u| u["username"] != "carol"));
}

#[test]
fn user_list_only_for_admins() {
    let srv = spawn("");
    let bob = login(&srv, "bob", PW);
    let (s, e) = send(&bob, "GET", format!("{}/api/users", srv.base), None);
    assert_eq!((s, e["error"].as_str()), (403, Some("forbidden")));
    let (s, _) = send(&bob, "POST", format!("{}/api/users", srv.base),
        Some(json!({"username": "eve", "password": "evepassword"})));
    assert_eq!(s, 403);

    let admin = login(&srv, "admin", PW);
    let (s, users) = send(&admin, "GET", format!("{}/api/users", srv.base), None);
    assert_eq!(s, 200);
    let names: Vec<&str> = users.as_array().unwrap().iter().map(|u| u["username"].as_str().unwrap()).collect();
    assert_eq!(names, vec!["admin", "bob"]);
}

#[test]
fn directory_for_every_signed_in_user() {
    let srv = spawn("[users.admin]\ndisplay_name = \"Owner\"\n");
    let anon = client();
    assert_eq!(anon.get(format!("{}/api/directory", srv.base)).send().unwrap().status(), 401);
    let bob = login(&srv, "bob", PW);
    let (s, dir) = send(&bob, "GET", format!("{}/api/directory", srv.base), None);
    assert_eq!(s, 200);
    assert_eq!(dir, json!([{"username": "admin", "display_name": "Owner"}, {"username": "bob", "display_name": "bob"}]));
}

#[test]
fn create_user_writes_htpasswd_and_sidecar() {
    let srv = spawn("");
    let admin = login(&srv, "admin", PW);
    let (s, u) = send(&admin, "POST", format!("{}/api/users", srv.base), Some(json!({
        "username": "band", "password": "bandpassword", "display_name": "Band",
        "is_admin": false, "can_upload": false})));
    assert_eq!(s, 201, "{u}");
    assert_eq!(u["username"], "band");

    let htpasswd = std::fs::read_to_string(srv.dir.path().join(".htpasswd")).unwrap();
    assert!(htpasswd.lines().any(|l| l.starts_with("band:$2")), "{htpasswd}");
    let sidecar = std::fs::read_to_string(srv.dir.path().join(".htwicket.toml")).unwrap();
    assert!(sidecar.contains("[users.band]") && sidecar.contains("display_name = \"Band\""), "{sidecar}");
    assert!(sidecar.contains("can_upload = false"), "{sidecar}");
    login(&srv, "band", "bandpassword");

    let (s, e) = send(&admin, "POST", format!("{}/api/users", srv.base),
        Some(json!({"username": "band", "password": "otherpassword"})));
    assert_eq!((s, e["error"].as_str()), (409, Some("exists")));
    let (s, e) = send(&admin, "POST", format!("{}/api/users", srv.base),
        Some(json!({"username": "drummer", "password": "short"})));
    assert_eq!((s, e["error"].as_str()), (400, Some("weak_password")));
    let (s, e) = send(&admin, "POST", format!("{}/api/users", srv.base),
        Some(json!({"username": "no spaces", "password": "longenough"})));
    assert_eq!((s, e["error"].as_str()), (400, Some("invalid_username")));
}

#[test]
fn update_and_reset_password() {
    let srv = spawn("");
    let admin = login(&srv, "admin", PW);
    let (s, _) = send(&admin, "PATCH", format!("{}/api/users/bob", srv.base),
        Some(json!({"display_name": "Robert", "can_upload": false, "password": "resetpassword"})));
    assert_eq!(s, 200);
    let (_, users) = send(&admin, "GET", format!("{}/api/users", srv.base), None);
    let bob = users.as_array().unwrap().iter().find(|u| u["username"] == "bob").unwrap().clone();
    assert_eq!(bob["display_name"], "Robert");
    assert_eq!(bob["can_upload"], false);
    login(&srv, "bob", "resetpassword");

    let (s, e) = send(&admin, "PATCH", format!("{}/api/users/nobody", srv.base), Some(json!({"display_name": "x"})));
    assert_eq!((s, e["error"].as_str()), (404, Some("not_found")));

    // Resetting the own password from the users view keeps the admin signed in
    let (s, _) = send(&admin, "PATCH", format!("{}/api/users/admin", srv.base),
        Some(json!({"password": "adminpassword2"})));
    assert_eq!(s, 200);
    let (s, _) = send(&admin, "GET", format!("{}/api/users", srv.base), None);
    assert_eq!(s, 200, "own session survives the reset");
}

#[test]
fn last_admin_cannot_be_demoted() {
    // Test config: "admin" is an admin by username, others by the is_admin field
    let srv = common::spawn_with("", "");
    let admin = login(&srv, "admin", PW);
    // Make bob an admin, then try to demote both
    let (s, _) = send(&admin, "PATCH", format!("{}/api/users/bob", srv.base), Some(json!({"is_admin": true})));
    assert_eq!(s, 200);
    let bob = login(&srv, "bob", PW);
    let (s, _) = send(&bob, "PATCH", format!("{}/api/users/bob", srv.base), Some(json!({"is_admin": false})));
    assert_eq!(s, 200, "another admin (by name) remains");

    // In the test config "admin" is an admin by username: the API reports that as locked.
    let (_, users) = send(&admin, "GET", format!("{}/api/users", srv.base), None);
    let a = users.as_array().unwrap().iter().find(|u| u["username"] == "admin").unwrap().clone();
    assert_eq!((a["is_admin"].as_bool(), a["is_admin_locked"].as_bool()), (Some(true), Some(true)));
}

#[test]
fn last_admin_by_field_is_protected() {
    let srv = common::spawn_admin_by_field("[users.admin]\nis_admin = true\n");
    let admin = login(&srv, "admin", PW);
    let (s, e) = send(&admin, "PATCH", format!("{}/api/users/admin", srv.base), Some(json!({"is_admin": false})));
    assert_eq!((s, e["error"].as_str()), (409, Some("last_admin")));
    let (_, me) = send(&admin, "GET", format!("{}/api/me", srv.base), None);
    assert_eq!(me["is_admin"], true);
}

#[test]
fn own_account_cannot_be_deleted() {
    let srv = spawn("");
    let admin = login(&srv, "admin", PW);
    let (s, e) = send(&admin, "DELETE", format!("{}/api/users/admin", srv.base), None);
    assert_eq!((s, e["error"].as_str()), (409, Some("self_delete")));

    let (s, _) = send(&admin, "DELETE", format!("{}/api/users/bob", srv.base), None);
    assert_eq!(s, 200);
    let htpasswd = std::fs::read_to_string(srv.dir.path().join(".htpasswd")).unwrap();
    assert!(!htpasswd.contains("bob:"));
    let (s, e) = send(&admin, "DELETE", format!("{}/api/users/bob", srv.base), None);
    assert_eq!((s, e["error"].as_str()), (404, Some("not_found")));
}
