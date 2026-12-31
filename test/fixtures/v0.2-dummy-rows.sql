-- DISPOSABLE TEST DATABASE ONLY. Known dummy password: dummy-test-password-123
INSERT INTO members(username,display_name,pass_hash,admin) VALUES ('admin','Legacy administrator','AAECAwQFBgcICQoLDA0ODw==:xiHQkhwEl0OTuIGTWFlhHQ+D0MPHynnpThWQE08pxtc=',true);
-- All seven synthetic accounts have distinct 16-byte salts; use the existing
-- Accounts PBKDF2-HMAC-SHA256 parameters (600,000 iterations, 256 bits).
INSERT INTO members(username,display_name,pass_hash) VALUES
 ('ownerqa','ownerqa','So8ViTUbIhEb6U0Mz078Gg==:xGk+m4ZJNE+41v2M/7B613gl3raTAOfXdPoQ+JZuhzU='),
 ('memberqa','memberqa','QUHEYQXIZWUYepozkWf9yg==:gqm54jAfr4tVwIfWYSvPpln41nPiYWpVogrRojdymf0='),
 ('apiqa','apiqa','gXtirmboKkoS6UMxP+isBA==:glOvJy9NxyVAxdCUY54mc2jnvDfLsp4Sedore2688Es='),
 ('qaui-chromium','qaui-chromium','umK/FNpWUpVZKDu8HltZDQ==:pNvFUwojO5Wqu4PCM0fMmkR4lf7e1zZKUKT+XcKOlnk='),
 ('qaui-webkit','qaui-webkit','ldTNm00GMrpfSiam+M7BXA==:7KvDoNbvXfD9rnr/FO4kHuZp07XiMEpQ9u9LJ4kxED8='),
 ('qaui-firefox','qaui-firefox','KnDCohRI2wiaE0mjFQTXSg==:EXNwvq25pDXh+npg6xjP8n9QxsXLSyVEBniaMwadm/Y=');
INSERT INTO entries(owner_id,kind,title,amount) SELECT id,'ASSET','Legacy asset test',99.50 FROM members WHERE username='ownerqa';
INSERT INTO personal_notes(owner_id,title,body) SELECT id,'Legacy note test','synthetic legacy data' FROM members WHERE username='ownerqa';
