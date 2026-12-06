-- Contract step: no deployed code calls rollback_restoration.
-- Its only caller was a branch of POST /api/restore that nothing in production
-- could reach, and that call swallowed errors, so dropping the function before
-- or after deploying the matching code cannot fail a request.

DROP FUNCTION IF EXISTS rollback_restoration(UUID);
