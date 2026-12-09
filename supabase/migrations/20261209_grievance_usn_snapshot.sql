ALTER TABLE public.grievances ADD COLUMN IF NOT EXISTS usn text;
UPDATE public.grievances g SET usn = s.usn FROM public.students s WHERE g.student_id = s.id AND g.usn IS NULL;
