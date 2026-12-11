"""
Per-account folder access ("shared with me").

A grant gives one named user read access to a folder and everything below it. Owners and admins
create and remove grants; the grantee can browse, watch and comment, but not change anything.
"""
from __future__ import annotations

from typing import List, Optional

from grpclib import GRPCError
from grpclib.const import Status as GrpcStatus
from sqlalchemy.orm import Session

import clapshot_grpc.proto.clapshot.organizer as org

from organizer.database.models import DbFolder, DbFolderGrant, DbFolderItems, DbUser
from .l10n import _


def folder_ancestor_ids(dbs: Session, folder_id: int) -> List[int]:
    """IDs from the topmost ancestor down to `folder_id` itself."""
    chain: List[int] = []
    current: Optional[int] = folder_id
    seen: set[int] = set()
    while current is not None and current not in seen:
        seen.add(current)
        chain.insert(0, current)
        parent = dbs.query(DbFolderItems).filter(DbFolderItems.subfolder_id == current).one_or_none()
        current = parent.folder_id if parent else None
    return chain


def covering_grant_folder(dbs: Session, folder_id: int, user_id: str) -> Optional[int]:
    """
    The granted folder that gives `user_id` access to `folder_id` (the folder itself or an ancestor),
    or None if there is no such grant. The topmost granted ancestor wins.
    """
    ancestors = folder_ancestor_ids(dbs, folder_id)
    granted = {g.folder_id for g in dbs.query(DbFolderGrant).filter(
        DbFolderGrant.user_id == user_id, DbFolderGrant.folder_id.in_(ancestors)).all()}
    for fid in ancestors:
        if fid in granted:
            return fid
    return None


def list_grants_for_folder(dbs: Session, folder_id: int) -> List[str]:
    """User IDs that have a grant on exactly this folder, sorted."""
    rows = dbs.query(DbFolderGrant.user_id).filter(DbFolderGrant.folder_id == folder_id).all()
    return sorted(r[0] for r in rows)


def granted_root_folders(dbs: Session, user_id: str) -> List[DbFolder]:
    """
    Folders granted to `user_id`, without those already reachable through another granted folder,
    and without the user's own folders. Sorted by title.
    """
    folders = dbs.query(DbFolder).join(DbFolderGrant, DbFolderGrant.folder_id == DbFolder.id).filter(
        DbFolderGrant.user_id == user_id, DbFolder.user_id != user_id).all()
    granted_ids = {f.id for f in folders}
    roots = [f for f in folders
             if not any(a in granted_ids for a in folder_ancestor_ids(dbs, f.id)[:-1])]
    return sorted(roots, key=lambda f: ((f.title or '').lower(), f.id))


def _check_can_manage(folder: DbFolder, ses: org.UserSessionData) -> None:
    if folder.user_id != ses.user.id and not ses.is_admin:
        raise GRPCError(GrpcStatus.PERMISSION_DENIED, _("Only the folder owner can share it with accounts"))


def drop_account_grants(dbs: Session, user_id: str, ses: org.UserSessionData) -> int:
    """
    Remove every grant of `user_id` (its sign-in account was deleted), so a later account with the
    same name starts without access. Admins only. Returns the number of grants removed. Caller commits.
    """
    if not ses.is_admin:
        raise GRPCError(GrpcStatus.PERMISSION_DENIED, _("Only administrators can do this"))
    return dbs.query(DbFolderGrant).filter(DbFolderGrant.user_id == user_id).delete()


def set_folder_grant(dbs: Session, folder_id: int, user_id: str, granted: bool, ses: org.UserSessionData,
                     user_name: Optional[str] = None) -> bool:
    """
    Give or take away `user_id`'s access to `folder_id`. Only the owner or an admin may do this.
    An account that has never signed in gets its user row here (the server keeps it and updates
    the name at first sign-in). Returns True if something changed. Caller commits.
    """
    folder = dbs.query(DbFolder).filter(DbFolder.id == folder_id).one_or_none()
    if not folder:
        raise GRPCError(GrpcStatus.NOT_FOUND, _("Folder not found"))
    _check_can_manage(folder, ses)

    if user_id == folder.user_id:
        raise GRPCError(GrpcStatus.INVALID_ARGUMENT, _("The owner already has access"))
    if len(user_id) > 255 or not user_id.strip():
        raise GRPCError(GrpcStatus.INVALID_ARGUMENT, _("Account not found"))
    if granted and not dbs.query(DbUser).filter(DbUser.id == user_id).one_or_none():
        dbs.add(DbUser(id=user_id, name=(user_name or user_id)[:255]))
        dbs.flush()

    existing = dbs.query(DbFolderGrant).filter(
        DbFolderGrant.folder_id == folder_id, DbFolderGrant.user_id == user_id).one_or_none()
    if granted and not existing:
        dbs.add(DbFolderGrant(folder_id=folder_id, user_id=user_id))
        return True
    if not granted and existing:
        dbs.delete(existing)
        return True
    return False
