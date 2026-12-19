CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,owner TEXT,task TEXT,agent TEXT,delivery TEXT,kind TEXT,body TEXT,link TEXT,reply TEXT,created INTEGER,UNIQUE(owner,task,agent,delivery));
 CREATE TABLE IF NOT EXISTS limits(identity TEXT PRIMARY KEY,minute INTEGER,n INTEGER);
