package com.family.portfolio.account;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Owner-only non-secret export; all business reads share one snapshot. */
@Service
public class AccountExportService {
    private final Accounts accounts;
    private final JdbcTemplate db;

    public AccountExportService(Accounts accounts,JdbcTemplate db){
        this.accounts=accounts;this.db=db;
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Map<String,Object> snapshot(String auth){
        // Revalidate in this snapshot: a logout/block/reset/deletion committed
        // after the normal authentication but before the snapshot must still
        // deny the export. Do not update the contended session row here.
        long id=accounts.authSnapshot(auth).id();
        var data=new LinkedHashMap<String,Object>();
        data.put("profile",db.queryForMap("SELECT username,display_name,email,phone,country,currency,login_email FROM members WHERE id=?",id));
        for(String table:AccountDeletionService.OWNER_TABLES){
            if(Set.of("vault_envelopes","api_connections").contains(table))continue;
            // JSONB is returned as text in this portable export; never include provider envelopes.
            String projection=table.equals("planner_state")?"owner_id,data::text AS data,version,updated_at":
                table.equals("financial_items")?"id,owner_id,module,currency,label,provider,data::text AS data,updated_at,source,external_id":"*";
            data.put(table,db.queryForList("SELECT "+projection+" FROM "+table+" WHERE owner_id=?",id));
        }
        data.put("api_connections",db.queryForList("SELECT provider,label,enabled,expires_at,last_sync,status,updated_at FROM api_connections WHERE owner_id=?",id));
        return data;
    }
}
