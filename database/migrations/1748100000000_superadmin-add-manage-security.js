exports.up = (pgm) => {
  pgm.sql(`
    UPDATE axymix_roles
    SET permissions = (
      SELECT jsonb_agg(DISTINCT perm ORDER BY perm)
      FROM (
        SELECT jsonb_array_elements_text(permissions) AS perm
        UNION ALL VALUES ('manage_security')
      ) t
    )
    WHERE name = 'superadmin'
      AND NOT (permissions @> '["manage_security"]'::jsonb);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    UPDATE axymix_roles
    SET permissions = permissions - 'manage_security'
    WHERE name = 'superadmin';
  `);
};
