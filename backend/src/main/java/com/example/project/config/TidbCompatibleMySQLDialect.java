package com.example.project.config;

import org.hibernate.dialect.MySQLDialect;
import org.hibernate.engine.jdbc.dialect.spi.DialectResolutionInfo;

import jakarta.persistence.Timeout;

/**
 * MySQL dialect that writes row locks as plain {@code FOR UPDATE}. For MySQL 8 Hibernate emits
 * {@code FOR UPDATE OF <alias>}, which the deployed database (TiDB Cloud) rejects, so every
 * {@code @Lock(PESSIMISTIC_WRITE)} query - boosting a listing, paying or confirming a rent bill -
 * failed there with a 500. Our locked queries read a single table, so the plain form locks exactly
 * the same rows on both MySQL and TiDB.
 */
public class TidbCompatibleMySQLDialect extends MySQLDialect {

    public TidbCompatibleMySQLDialect() {
        super();
    }

    public TidbCompatibleMySQLDialect(DialectResolutionInfo info) {
        super(info);
    }

    @Override
    public String getForUpdateString(String aliases) {
        return getForUpdateString();
    }

    @Override
    public String getWriteLockString(String aliases, Timeout timeout) {
        return getWriteLockString(timeout);
    }

    @Override
    public String getWriteLockString(String aliases, int timeout) {
        return getWriteLockString(timeout);
    }

    @Override
    public String getReadLockString(String aliases, Timeout timeout) {
        return getReadLockString(timeout);
    }

    @Override
    public String getReadLockString(String aliases, int timeout) {
        return getReadLockString(timeout);
    }
}
