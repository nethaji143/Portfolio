-- DISPOSABLE TEST DATABASE ONLY. Known dummy password: dummy-test-password-123
INSERT INTO members(username,display_name,pass_hash,admin) VALUES ('admin','Legacy administrator','AAECAwQFBgcICQoLDA0ODw==:xiHQkhwEl0OTuIGTWFlhHQ+D0MPHynnpThWQE08pxtc=',true);
INSERT INTO members(username,display_name,pass_hash)
SELECT u,u,pass_hash FROM members CROSS JOIN unnest(ARRAY['ownerqa','memberqa','apiqa','qaui-chromium','qaui-webkit','qaui-firefox']) AS u WHERE username='admin';
INSERT INTO entries(owner_id,kind,title,amount) SELECT id,'ASSET','Legacy asset test',99.50 FROM members WHERE username='ownerqa';
INSERT INTO personal_notes(owner_id,title,body) SELECT id,'Legacy note test','synthetic legacy data' FROM members WHERE username='ownerqa';
