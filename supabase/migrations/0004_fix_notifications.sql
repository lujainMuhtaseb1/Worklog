-- WORKLOG — Fix notification duplicates

begin;

-- إزالة التكرارات القديمة إن وجدت
delete from notifications a
using notifications b
where a.id > b.id
  and a.type = b.type
  and a.related_date = b.related_date
  and a.related_date is not null;

-- منع تكرار نفس التنبيه لنفس التاريخ
alter table notifications
drop constraint if exists unique_notification_type_date;

alter table notifications
add constraint unique_notification_type_date
unique (type, related_date);

commit;