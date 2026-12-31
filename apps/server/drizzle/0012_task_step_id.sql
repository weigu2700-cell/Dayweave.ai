-- 包括回收站中的记事。保留顺序、勾选和已有标识，避免重跑时改变身份。
UPDATE family_tasks AS task
SET steps = (
  SELECT jsonb_agg(
    CASE WHEN item ? 'stepId' THEN item
         ELSE item || jsonb_build_object('stepId', gen_random_uuid())
    END ORDER BY position
  )
  FROM jsonb_array_elements(task.steps) WITH ORDINALITY AS entries(item, position)
)
WHERE jsonb_array_length(task.steps) > 0;
