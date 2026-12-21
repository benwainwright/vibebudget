-- The app no longer parks money that has left a pot in an "on its way" account, so forget where that money was kept.
DELETE FROM "settings" WHERE "key" = 'money-on-its-way';
