from __future__ import annotations

import json

import clapshot_grpc.proto.clapshot as clap
import clapshot_grpc.proto.clapshot.organizer as org

import organizer
from organizer.config import PATH_COOKIE_NAME
from organizer.database.models import DbFolder, DbFolderGrant, DbUser
from organizer.helpers.grants import granted_root_folders
from organizer.testing_methods import _create_test_folder_and_session


# Per-account folder grants ("Shared with me"): exercised through navigate_page / cmd_from_client
# and the rendered pages, asserting what the grantee can and cannot see or do.


def _session(user_id: str, headers: dict | None = None) -> org.UserSessionData:
    return org.UserSessionData(
        sid=f"{user_id}_sid", user=clap.UserInfo(id=user_id, name=user_id.title()),
        is_admin=False, cookies={}, http_headers=headers or {})


def _add_user(oi: organizer.OrganizerInbound, user_id: str) -> None:
    with oi.db_new_session() as dbs:
        dbs.add(DbUser(id=user_id, name=user_id.title()))
        dbs.commit()


def _listing(page: org.ClientShowPageRequest) -> clap.PageItemFolderListing:
    return next(pi.folder_listing for pi in page.page_items if pi.folder_listing)


def _folder_ids(page: org.ClientShowPageRequest) -> list[int]:
    return [int(it.folder.id) for it in _listing(page).items if it.folder]


async def _grant(oi, owner_ses, folder_id: int, user_id: str, granted: bool = True) -> None:
    await oi.cmd_from_client(org.CmdFromClientRequest(
        ses=owner_ses, cmd="set_folder_grant",
        args=json.dumps({"folder_id": folder_id, "user_id": user_id, "granted": granted})))


async def _owner_with_folders(oi):
    """Owner with: root -> Concert -> Encore, and root -> Private."""
    owner_ses, owner_root = await _create_test_folder_and_session(oi)
    with oi.db_new_session() as dbs:
        concert = await oi.folders_helper.create_folder(dbs, owner_ses, owner_root, "Concert")
        encore = await oi.folders_helper.create_folder(dbs, owner_ses, concert, "Encore")
        private = await oi.folders_helper.create_folder(dbs, owner_ses, owner_root, "Private")
        ids = (owner_root.id, concert.id, encore.id, private.id)
        dbs.commit()
    return owner_ses, ids


async def org_test__folder_grants__visible_in_granted_page(oi: organizer.OrganizerInbound):
    """A granted folder shows up on the grantee's "Shared with me" page; ungranted ones don't."""
    owner_ses, (_root, concert, _encore, private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    band = _session("band")

    page = await oi.navigate_page(org.NavigatePageRequest(ses=band, page_id="granted"))
    assert page.page_id == "granted"
    assert _folder_ids(page) == [], "nothing granted yet"

    await _grant(oi, owner_ses, concert, "band")
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "band").count() == 1

    page = await oi.navigate_page(org.NavigatePageRequest(ses=band, page_id="granted"))
    assert _folder_ids(page) == [concert]
    assert private not in _folder_ids(page)
    listing = _listing(page)
    assert listing.allow_upload is False and listing.allow_reordering is False
    assert all(it.popup_actions == [] for it in listing.items), "grantee gets no folder actions"

    # Granting twice changes nothing
    await _grant(oi, owner_ses, concert, "band")
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "band").count() == 1
    print("folder_grants visible_in_granted_page OK")


async def org_test__folder_grants__subfolders_reachable(oi: organizer.OrganizerInbound):
    """The grantee can open the granted folder and its subfolders; the path starts at the granted folder."""
    owner_ses, (owner_root, concert, encore, _private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    band = _session("band")
    await _grant(oi, owner_ses, concert, "band")

    # Open from the granted page (as the client does)
    await oi.cmd_from_client(org.CmdFromClientRequest(ses=band, cmd="open_folder", args=json.dumps({"id": concert})))
    page = await oi.pages_helper.construct_navi_page(band, band.cookies[PATH_COOKIE_NAME])
    assert page.page_id == f"granted.{concert}", page.page_id
    assert _folder_ids(page) == [encore]

    await oi.cmd_from_client(org.CmdFromClientRequest(ses=band, cmd="open_folder", args=json.dumps({"id": encore})))
    page = await oi.pages_helper.construct_navi_page(band, band.cookies[PATH_COOKIE_NAME])
    crumbs = json.loads(_listing(page).listing_data["breadcrumbs"])
    assert [c["id"] for c in crumbs] == [concert, encore], f"owner's root must not appear: {crumbs}"
    assert page.page_id == f"granted.{concert}.{encore}"

    # A forged path that includes the owner's root is cut down to the granted folder
    page = await oi.pages_helper.construct_navi_page(band, json.dumps([owner_root, concert, encore]))
    assert [c["id"] for c in json.loads(_listing(page).listing_data["breadcrumbs"])] == [concert, encore]

    # Direct link ?p=granted.<concert>.<encore>
    page = await oi.navigate_page(org.NavigatePageRequest(ses=band, page_id=f"granted.{concert}.{encore}"))
    assert page.page_title == "Encore"
    print("folder_grants subfolders_reachable OK")


async def org_test__folder_grants__ungranted_url_falls_back_to_root(oi: organizer.OrganizerInbound):
    """Opening someone else's folder by URL without a grant shows the user's own root."""
    owner_ses, (owner_root, concert, _encore, private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    band = _session("band")
    await _grant(oi, owner_ses, concert, "band")

    for page_id in (str(private), f"granted.{private}", f"{owner_root}.{private}", str(owner_root)):
        page = await oi.navigate_page(org.NavigatePageRequest(ses=band, page_id=page_id))
        crumbs = json.loads(_listing(page).listing_data["breadcrumbs"])
        assert len(crumbs) == 1 and crumbs[0]["id"] not in (owner_root, private, concert), \
            f"{page_id}: expected band's own root, got {crumbs}"
    print("folder_grants ungranted_url_falls_back_to_root OK")


async def org_test__folder_grants__revoke_takes_effect(oi: organizer.OrganizerInbound):
    """After revoking, the folder disappears from "Shared with me" and its URL falls back to the root."""
    owner_ses, (_root, concert, encore, _private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    band = _session("band")
    await _grant(oi, owner_ses, concert, "band")
    await _grant(oi, owner_ses, concert, "band", granted=False)

    with oi.db_new_session() as dbs:
        assert granted_root_folders(dbs, "band") == []
    page = await oi.navigate_page(org.NavigatePageRequest(ses=band, page_id="granted"))
    assert _folder_ids(page) == []

    page = await oi.navigate_page(org.NavigatePageRequest(ses=band, page_id=f"granted.{concert}.{encore}"))
    crumbs = json.loads(_listing(page).listing_data["breadcrumbs"])
    assert concert not in [c["id"] for c in crumbs] and encore not in [c["id"] for c in crumbs]
    print("folder_grants revoke_takes_effect OK")


async def org_test__folder_grants__non_owner_cannot_grant(oi: organizer.OrganizerInbound):
    """Only the owner (or an admin) can grant; a grantee can't pass access on."""
    owner_ses, (_root, concert, _encore, private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    _add_user(oi, "stranger")
    band = _session("band")
    stranger = _session("stranger")

    await _grant(oi, stranger, private, "stranger")
    await _grant(oi, owner_ses, concert, "band")
    await _grant(oi, band, concert, "stranger")

    with oi.db_new_session() as dbs:
        rows = {(g.folder_id, g.user_id) for g in dbs.query(DbFolderGrant).all()}
    assert rows == {(concert, "band")}, rows

    # Admin may grant
    _add_user(oi, "admin")
    admin = org.UserSessionData(sid="admin_sid", user=clap.UserInfo(id="admin", name="Admin"), is_admin=True, cookies={})
    await _grant(oi, admin, private, "stranger")
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.folder_id == private).count() == 1

    # An account that has never signed in can be granted; its user row is created
    await _grant(oi, owner_ses, concert, "newcomer")
    with oi.db_new_session() as dbs:
        assert dbs.query(DbUser).filter(DbUser.id == "newcomer").one().name == "newcomer"
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "newcomer").count() == 1
    print("folder_grants non_owner_cannot_grant OK")


async def org_test__folder_grants__no_upload_or_changes(oi: organizer.OrganizerInbound):
    """The grantee can't upload into, create in, rename or move a granted folder."""
    owner_ses, (_root, concert, encore, _private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    band = _session("band", headers={"x-remote-user-can-upload": "true"})
    await _grant(oi, owner_ses, concert, "band")

    page = await oi.pages_helper.construct_navi_page(band, json.dumps([concert]))
    listing = _listing(page)
    assert listing.allow_upload is False, "no upload into a granted folder"
    assert listing.popup_actions == [], "no 'new folder' in a granted folder"
    assert "folder_grants" not in listing.listing_data

    await oi.cmd_from_client(org.CmdFromClientRequest(ses=band, cmd="rename_folder",
        args=json.dumps({"id": encore, "new_name": "Hacked"})))
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolder).filter(DbFolder.id == encore).one().title == "Encore"

    from organizer.authz_methods import check_action_authorization
    with oi.db_new_session() as dbs:
        fld = dbs.query(DbFolder).filter(DbFolder.id == concert).one()
        try:
            await check_action_authorization(oi, "upload_to_folder", folder=fld, ses=band)
            assert False, "upload_to_folder must be denied"
        except Exception as e:
            assert "PERMISSION_DENIED" in str(getattr(e, "status", e)), e
    print("folder_grants no_upload_or_changes OK")


async def org_test__folder_grants__band_lands_on_granted(oi: organizer.OrganizerInbound):
    """An account without upload rights that has grants lands on "Shared with me"; the owner sees the grants."""
    owner_ses, (_root, concert, _encore, _private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    band = _session("band", headers={"x-remote-user-can-upload": "false"})

    page = await oi.navigate_page(org.NavigatePageRequest(ses=band))
    assert page.page_id != "granted", "no grants yet: own root"

    await _grant(oi, owner_ses, concert, "band")
    page = await oi.navigate_page(org.NavigatePageRequest(ses=band))
    assert page.page_id == "granted" and _folder_ids(page) == [concert]

    # The owner's listing tells the share sheet who has access
    owner_page = await oi.navigate_page(org.NavigatePageRequest(ses=owner_ses))
    grants = json.loads(_listing(owner_page).listing_data["folder_grants"])
    assert grants == {str(concert): ["band"]}, grants
    concert_item = next(it for it in _listing(owner_page).items if it.folder and int(it.folder.id) == concert)
    assert "popup_share_accounts" in concert_item.popup_actions
    print("folder_grants band_lands_on_granted OK")


async def org_test__folder_grants__cleanup_keeps_viewers(oi: organizer.OrganizerInbound):
    """An account that only watches shared folders is not "empty": cleanup keeps it and its grants."""
    from organizer.folder_op_methods import _cleanup_empty_user
    owner_ses, (_root, concert, _encore, _private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    await _grant(oi, owner_ses, concert, "band")
    with oi.db_new_session() as dbs:
        assert await _cleanup_empty_user(dbs, "band", oi.log) is False
        dbs.commit()
    with oi.db_new_session() as dbs:
        assert dbs.query(DbUser).filter(DbUser.id == "band").count() == 1
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "band").count() == 1
    print("folder_grants cleanup_keeps_viewers OK")


async def org_test__folder_grants__granted_flag_must_be_boolean(oi: organizer.OrganizerInbound):
    """A non-boolean `granted` (e.g. the string "false") is rejected, never read as a grant."""
    owner_ses, (_root, concert, _encore, _private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    try:
        await oi.cmd_from_client(org.CmdFromClientRequest(
            ses=owner_ses, cmd="set_folder_grant",
            args=json.dumps({"folder_id": concert, "user_id": "band", "granted": "false"})))
    except Exception:
        pass
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "band").count() == 0
    print("folder_grants granted_flag_must_be_boolean OK")


async def org_test__folder_grants__dropped_with_account(oi: organizer.OrganizerInbound):
    """Deleting an account drops its grants (admins only), so a later account of that name starts empty."""
    owner_ses, (_root, concert, _encore, private) = await _owner_with_folders(oi)
    _add_user(oi, "band")
    await _grant(oi, owner_ses, concert, "band")
    await _grant(oi, owner_ses, private, "band")

    async def drop(ses):
        try:
            await oi.cmd_from_client(org.CmdFromClientRequest(
                ses=ses, cmd="drop_account_grants", args=json.dumps({"user_id": "band"})))
        except Exception:
            pass

    await drop(owner_ses)   # not an admin
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "band").count() == 2

    _add_user(oi, "admin")
    await drop(org.UserSessionData(sid="admin_sid", user=clap.UserInfo(id="admin", name="Admin"), is_admin=True, cookies={}))
    with oi.db_new_session() as dbs:
        assert dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == "band").count() == 0
    print("folder_grants dropped_with_account OK")
