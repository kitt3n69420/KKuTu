/*
 * 표를 다시 만들 때 "<이름>_new"에 다 만든 뒤 한 번에 바꿔치기한다.
 * 만드는 도중에 실패하거나 중지돼도 원래 표는 그대로 남는다. (stats_helper.js, build_classic_table.js, build_mission_table.js)
 */

/** 다시 만드는 동안 쓰는 표 이름 */
exports.newName = function (table) {
	return table + "_new";
};

/**
 * 원래 표를 지우고 "<이름>_new"를 "<이름>"으로 바꾸는 SQL. DO 블록 하나라 한 트랜잭션으로 돈다.
 * 인덱스 이름(<이름>_new_pkey 등)도 <이름>_pkey로 되돌린다. 안 되돌리면 다음에 <이름>_new를 만들 때 이름이 겹쳐 PostgreSQL이 _pkey1처럼 숫자를 붙인다.
 */
exports.swapSql = function (table) {
	var tmp = exports.newName(table);
	return "DO $$ DECLARE r record; BEGIN " +
		"DROP TABLE IF EXISTS " + table + "; " +
		"ALTER TABLE " + tmp + " RENAME TO " + table + "; " +
		"FOR r IN SELECT indexname FROM pg_indexes WHERE schemaname = current_schema() AND tablename = '" + table + "' " +
		"AND left(indexname, " + tmp.length + ") = '" + tmp + "' LOOP " +
		"EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, '" + table + "' || substr(r.indexname, " + (tmp.length + 1) + ")); " +
		"END LOOP; END $$";
};
