SELECT 'CREATE DATABASE "account-db"'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'account-db')\gexec

SELECT 'CREATE DATABASE "transaction-db"'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'transaction-db')\gexec
