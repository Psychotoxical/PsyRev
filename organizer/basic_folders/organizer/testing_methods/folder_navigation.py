from __future__ import annotations

import json

import clapshot_grpc.proto.clapshot as clap
import clapshot_grpc.proto.clapshot.organizer as org

import organizer
from organizer.config import PATH_COOKIE_NAME
from organizer.database.models import DbUser
from organizer.testing_methods import _create_test_folder_and_session


# Folder paths opened from the URL (?p=1.2, e.g. after a reload or from a link) must become the
# session's current folder, so follow-up actions (upload callback, moves) re-render that folder.


async def org_test__folder_navigation__url_path_becomes_current(oi: organizer.OrganizerInbound):
    """navigate_page with a folder path stores it in the session's path cookie."""
    ses, root = await _create_test_folder_and_session(oi)
    with oi.db_new_session() as dbs:
        cut = await oi.folders_helper.create_folder(dbs, ses, root, "Rough cut")
        root_id, cut_id = root.id, cut.id
        dbs.commit()

    ses.cookies.pop(PATH_COOKIE_NAME, None)
    page = await oi.navigate_page(org.NavigatePageRequest(ses=ses, page_id=f"{root_id}.{cut_id}"))
    assert page.page_title == "Rough cut"
    assert json.loads(ses.cookies.get(PATH_COOKIE_NAME, "[]")) == [root_id, cut_id], ses.cookies

    # A later re-render without an explicit page (as after an upload) stays in that folder
    again = await oi.pages_helper.construct_navi_page(ses, None)
    assert again.page_title == "Rough cut"


async def org_test__folder_navigation__foreign_url_path_not_kept(oi: organizer.OrganizerInbound):
    """A path the user may not see is not kept as the current folder."""
    _owner_ses, owner_root = await _create_test_folder_and_session(oi)
    with oi.db_new_session() as dbs:
        dbs.add(DbUser(id="guest", name="Guest"))
        dbs.commit()
    guest = org.UserSessionData(sid="guest_sid", user=clap.UserInfo(id="guest", name="Guest"),
                                is_admin=False, cookies={}, http_headers={})

    page = await oi.navigate_page(org.NavigatePageRequest(ses=guest, page_id=str(owner_root.id)))
    assert owner_root.id not in json.loads(guest.cookies.get(PATH_COOKIE_NAME, "[]")), guest.cookies
    assert page.page_title != owner_root.title or owner_root.user_id == "guest"
