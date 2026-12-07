ALTER TABLE `request_types` ADD `auto_issue` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- خطابا التعريف يصدران آلياً (قرار المالك، naf-terms.md §١٦-١٧).
UPDATE request_types SET auto_issue = 1 WHERE id IN ('rt_salary', 'rt_employment') AND kind = 'letter';
--> statement-breakpoint
-- شهادة الخبرة بموافقة الموارد البشرية وحدها. نصٌّ رسمي تراجعه ناف قبل الاعتماد (م64 من نظام العمل).
INSERT OR IGNORE INTO request_types (id, name_ar, kind, template, approval_chain, auto_issue, active) VALUES
  ('rt_experience', 'شهادة خبرة', 'letter',
   '{{addressee}}

تشهد {{company}} بأن {{name}}، بموجب هوية رقم {{idNumber}}، {{worked}} لديها بوظيفة {{title}} في المدة من {{hireDate}} إلى {{endDate}}.

وقد أُعطيت هذه الشهادة بناءً على {{request}} دون أدنى مسؤولية على الشركة.',
   '["hr"]', 0, 1);
