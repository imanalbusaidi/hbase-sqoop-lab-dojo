const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* ================= HBase shell simulator ================= */
const HB=(()=>{
 let T={},imp=new Set(),clock=1734600000000,cnt=0;
 const ts=()=>(clock+=Math.floor(1500+Math.random()*30000));
 const sec=(a=.005,b=.09)=>(a+Math.random()*(b-a)).toFixed(4);
 const KNOWN=['SingleColumnValueFilter','SingleColumnValueExcludeFilter','CompareFilter','BinaryComparator'];
 const snap=()=>JSON.stringify({T,imp:[...imp],clock});
 const restore=s=>{const o=JSON.parse(s);T=o.T;imp=new Set(o.imp);clock=o.clock};
 const reset=()=>{T={};imp=new Set()};
 function parse(src){let i=0;const s=src;
  const ws=()=>{while(i<s.length&&/\s/.test(s[i]))i++};
  function val(){ws();const c=s[i];
   if(c==="'"||c==='"'){i++;let o='';while(i<s.length&&s[i]!==c)o+=s[i++];if(s[i]!==c)throw'SyntaxError: unterminated string';i++;return o}
   if(c==='{'){i++;const h={};ws();if(s[i]==='}'){i++;return h}
    for(;;){ws();let k;if(s[i]==="'"||s[i]==='"')k=val();else{const m=/^[A-Za-z_]\w*/.exec(s.slice(i));if(!m)throw'SyntaxError: unexpected token in { }';k=m[0];i+=k.length}
     ws();if(s.slice(i,i+2)!=='=>')throw"SyntaxError: expected '=>' after "+k;i+=2;h[k]=val();ws();
     if(s[i]===','){i++;continue}if(s[i]==='}'){i++;break}throw"SyntaxError: expected '}'"}
    return h}
   let m=/^-?\d+/.exec(s.slice(i));if(m){i+=m[0].length;return +m[0]}
   m=/^(true|false)\b/.exec(s.slice(i));if(m){i+=m[0].length;return m[0]==='true'}
   m=/^[A-Za-z_][\w.:]*/.exec(s.slice(i));if(m)throw"NameError: undefined local variable or method `"+m[0]+"' for #<Object>";
   throw'SyntaxError: syntax error, unexpected '+(c===undefined?'end of input':"'"+c+"'")}
  const a=[];ws();if(i>=s.length)return a;
  for(;;){a.push(val());ws();if(i>=s.length)break;if(s[i]===','){i++;continue}throw"SyntaxError: syntax error, unexpected '"+s[i]+"'"}
  return a}
 const JRX=/(SingleColumnValue(?:Exclude)?Filter)\.new\(\s*Bytes\.toBytes\(\s*'([^']*)'\s*\)\s*,\s*Bytes\.toBytes\(\s*'([^']*)'\s*\)\s*,\s*CompareFilter::CompareOp\.valueOf\(\s*'([A-Z_]+)'\s*\)\s*,\s*BinaryComparator\.new\(\s*Bytes\.toBytes\(\s*'([^']*)'\s*\)\s*\)\s*\)/g;
 const OPS={EQUAL:'=',NOT_EQUAL:'!=',GREATER:'>',GREATER_OR_EQUAL:'>=',LESS:'<',LESS_OR_EQUAL:'<='};
 function cmpOK(a,op,cmp){let v=cmp.v,x=a;if(cmp.k==='binaryprefix')x=a.slice(0,v.length);if(cmp.k==='substring')return op==='='?a.includes(v):!a.includes(v);
  const r=x<v?-1:x>v?1:0;return{'=':r===0,'!=':r!==0,'>':r>0,'>=':r>=0,'<':r<0,'<=':r<=0}[op]}
 function comp(s){const m=/^(binaryprefix|binary|substring):(.*)$/.exec(s);if(!m)throw"IllegalArgumentException: bad comparator '"+s+"'";return{k:m[1],v:m[2]}}
 function splitArgs(s){const out=[];let cur='',q=null;for(const ch of s){if(q){cur+=ch;if(ch===q)q=null}else if(ch==="'"||ch==='"'){q=ch;cur+=ch}else if(ch===','){out.push(cur.trim());cur=''}else cur+=ch}out.push(cur.trim());return out.map(x=>x.replace(/^['"]|['"]$/g,''))}
 function pfilter(f){
  if(f.startsWith('\u0001J|')){const[,type,fam,q,op,v]=f.split('|');return{type,fam,q,op:OPS[op],cmp:{k:'binary',v}}}
  const m=/^\s*(\w+)\s*\(([\s\S]*)\)\s*$/.exec(f);if(!m)throw"IllegalArgumentException: invalid filter string";
  const n=m[1],a=splitArgs(m[2]);
  if(['ValueFilter','RowFilter','QualifierFilter','FamilyFilter'].includes(n)){if(a.length!==2)throw n+' needs 2 arguments';return{type:n,op:a[0],cmp:comp(a[1])}}
  if(n==='ColumnRangeFilter')return{type:n,min:a[0],minI:a[1]==='true',max:a[2],maxI:a[3]==='true'};
  if(n==='SingleColumnValueFilter'||n==='SingleColumnValueExcludeFilter')return{type:n,fam:a[0],q:a[1],op:a[2],cmp:comp(a[3])};
  throw"IllegalArgumentException: Filter Name "+n+" not supported"}
 const tbl=n=>{if(!T[n])throw'Unknown table '+n+'!';return T[n]};
 const en=t=>{if(!t.en)throw t.name+' is disabled.'};
 const latest=r=>Object.keys(r).sort().filter(c=>r[c].length).map(c=>({c,ts:r[c][0].ts,v:r[c][0].v}));
 function rowsOut(t,filter){const out=[];for(const rk of Object.keys(t.rows).sort()){let cells=latest(t.rows[rk]);if(!cells.length)continue;
   if(filter){const f=filter,fc=c=>c.c.split(':');
    if(f.type==='RowFilter'){if(!cmpOK(rk,f.op,f.cmp))continue}
    else if(f.type==='ValueFilter')cells=cells.filter(c=>cmpOK(c.v,f.op,f.cmp));
    else if(f.type==='QualifierFilter')cells=cells.filter(c=>cmpOK(fc(c)[1],f.op,f.cmp));
    else if(f.type==='FamilyFilter')cells=cells.filter(c=>cmpOK(fc(c)[0],f.op,f.cmp));
    else if(f.type==='ColumnRangeFilter')cells=cells.filter(c=>{const q=fc(c)[1];return(f.minI?q>=f.min:q>f.min)&&(f.maxI?q<=f.max:q<f.max)});
    else{const key=f.fam+':'+f.q,hit=cells.find(c=>c.c===key);if(hit&&!cmpOK(hit.v,f.op,f.cmp))continue;if(f.type==='SingleColumnValueExcludeFilter')cells=cells.filter(c=>c.c!==key)}
    if(!cells.length)continue}
   out.push([rk,cells])}return out}
 function fdesc(t){return Object.keys(t.fam).sort().map(f=>{const x=t.fam[f];return`{NAME => '${f}', DATA_BLOCK_ENCODING => 'NONE', BLOOMFILTER => 'ROW', REPLICATION_SCOPE => '0', VERSIONS => '${x.ver}', COMPRESSION => '${x.comp}', MIN_VERSIONS => '0', TTL => 'FOREVER', KEEP_DELETED_CELLS => 'FALSE', BLOCKSIZE => '65536', IN_MEMORY => 'false', BLOCKCACHE => 'true'}`}).join('\n')}
 const fams=t=>Object.keys(t.fam).sort().map(f=>f+':*').join(', ');
 const HELP='Commands in this simulator:\n  list, create, put, get, scan, delete, deleteall, count, truncate,\n  disable, enable, drop, describe, alter, exists, status, import, clear\nFilters: SingleColumnValueFilter(.new / string), SingleColumnValueExcludeFilter,\n  ValueFilter, RowFilter, QualifierFilter, FamilyFilter, ColumnRangeFilter';
 function run(line,silent){
  const raw=line.replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"').trim();
  if(!raw)return{out:'',err:false};if(!silent)cnt++;
  const m=/^(\w+)\s*([\s\S]*)$/.exec(raw);if(!m)return{out:'SyntaxError: unexpected input',err:true};
  const cmd=m[1];let rest=m[2];
  try{
   if(cmd==='import'){const cls=rest.trim().split('.').pop();if(!/^org\.apache\.hadoop\.hbase\.filter\.\w+$/.test(rest.trim()))throw"NameError: missing class name ('"+rest.trim()+"')";imp.add(cls);return{out:'=> Java::OrgApacheHadoopHbaseFilter::'+cls,err:false}}
   rest=rest.replace(JRX,(all,type,fa,q,op,v)=>{for(const need of[type,'CompareFilter','BinaryComparator'])if(!imp.has(need))throw'NameError: uninitialized constant '+need+'\n(import it first: import org.apache.hadoop.hbase.filter.'+need+')';return"'\u0001J|"+type+'|'+fa+'|'+q+'|'+op+'|'+v+"'"});
   if(/\b(SingleColumnValue\w*Filter)\.new/.test(rest))throw'SyntaxError: could not read the Java filter, check the brackets and quotes';
   const a=parse(rest);const s=x=>{if(typeof x!=='string')throw'ArgumentError: expected a quoted name';return x};
   switch(cmd){
    case 'help':return{out:HELP};
    case 'status':return{out:'1 active master, 0 backup masters, 1 servers, 0 dead, '+(Object.keys(T).length+2).toFixed(4)+' average load'};
    case 'version':return{out:'1.2.0-cdh5.13.0, rUnknown, Wed Oct  4 11:16:18 PDT 2017'};
    case 'whoami':return{out:'cloudera (auth:SIMPLE)'};
    case 'list':{const n=Object.keys(T).sort();return{out:'TABLE\n'+n.map(x=>x+'\n').join('')+n.length+' row(s) in '+sec()+' seconds\n\n=> ['+n.map(x=>'"'+x+'"').join(', ')+']'}}
    case 'exists':{const n=s(a[0]);return{out:'Table '+n+' does '+(T[n]?'':'not ')+'exist\n0 row(s) in '+sec()+' seconds'}}
    case 'create':{const n=s(a[0]);if(T[n])throw'Table already exists: '+n+'!';if(a.length<2)throw'Table must have at least one column family';
     const t={name:n,en:true,fam:{},rows:{}};for(const f of a.slice(1)){if(typeof f==='string')t.fam[f]={ver:1,comp:'NONE'};else if(f&&f.NAME)t.fam[f.NAME]={ver:+(f.VERSIONS||1),comp:String(f.COMPRESSION||'NONE').toUpperCase()};else throw'ArgumentError: column family spec must include NAME'}
     T[n]=t;return{out:'0 row(s) in '+sec(1,2.5)+' seconds\n\n=> Hbase::Table - '+n}}
    case 'put':{const t=tbl(s(a[0]));en(t);if(a.length<4)throw'ArgumentError: wrong number of arguments ('+a.length+' for 4)';
     const rk=String(a[1]),col=s(a[2]),v=String(a[3]);const[f,q='']=col.split(/:(.*)/s);if(!t.fam[f])throw"org.apache.hadoop.hbase.regionserver.NoSuchColumnFamilyException: Column family "+f+" does not exist in region "+t.name;
     const key=f+':'+q;t.rows[rk]=t.rows[rk]||{};const arr=t.rows[rk][key]=t.rows[rk][key]||[];arr.unshift({ts:ts(),v});arr.length=Math.min(arr.length,t.fam[f].ver);return{out:'0 row(s) in '+sec()+' seconds'}}
    case 'get':{const t=tbl(s(a[0]));en(t);if(a.length<2)throw'ArgumentError: wrong number of arguments (1 for 2): get needs a row key';const r=t.rows[String(a[1])]||{};let cols=null,ver=1;
     for(const x of a.slice(2)){if(typeof x==='string')(cols=cols||[]).push(x);else if(x){if(x.COLUMN)(cols=cols||[]).push(...[].concat(x.COLUMN));if(x.COLUMNS)(cols=cols||[]).push(...[].concat(x.COLUMNS));if(x.VERSIONS)ver=+x.VERSIONS}}
     const lines=[];for(const c of Object.keys(r).sort()){if(cols&&!cols.some(k=>k.includes(':')?k===c:c.startsWith(k+':')))continue;for(const e of r[c].slice(0,ver))lines.push(' '+c.padEnd(16)+' timestamp='+e.ts+', value='+e.v)}
     return{out:'COLUMN'.padEnd(17)+' CELL\n'+lines.map(l=>l+'\n').join('')+lines.length+' row(s) in '+sec()+' seconds'}}
    case 'scan':{const t=tbl(s(a[0]));en(t);let f=null,note='';const o=a[1]||{};
     if(o.FILTER)f=pfilter(o.FILTER);else{const k=Object.keys(o).find(k=>k.toUpperCase()==='FILTER');if(k)note="\n(note: the key '"+k+"' is not FILTER in capitals, so HBase ignored it and returned every row)"}
     const rows=rowsOut(t,f);const L=[];for(const[rk,cells]of rows)for(const c of cells)L.push(' '+rk.padEnd(6)+' column='+c.c+', timestamp='+c.ts+', value='+c.v);
     return{out:'ROW    COLUMN+CELL\n'+L.map(l=>l+'\n').join('')+rows.length+' row(s) in '+sec()+' seconds'+note}}
    case 'delete':{const t=tbl(s(a[0]));en(t);const r=t.rows[String(a[1])];const c=s(a[2]);if(r)delete r[c.includes(':')?c:c+':'];return{out:'0 row(s) in '+sec()+' seconds'}}
    case 'deleteall':{const t=tbl(s(a[0]));en(t);const r=t.rows[String(a[1])];if(r){if(a[2])delete r[a[2]];else delete t.rows[String(a[1])]}return{out:'0 row(s) in '+sec()+' seconds'}}
    case 'count':{const t=tbl(s(a[0]));en(t);const n=Object.values(t.rows).filter(r=>latest(r).length).length;return{out:n+' row(s) in '+sec()+' seconds\n\n=> '+n}}
    case 'truncate':{const t=tbl(s(a[0]));t.rows={};t.en=true;return{out:"Truncating '"+t.name+"' table (it may take a while):\n - Disabling table...\n - Truncating table...\n0 row(s) in "+sec(3,4)+' seconds'}}
    case 'disable':{const t=tbl(s(a[0]));t.en=false;return{out:'0 row(s) in '+sec(1.2,2.5)+' seconds'}}
    case 'enable':{const t=tbl(s(a[0]));t.en=true;return{out:'0 row(s) in '+sec(1.2,2.5)+' seconds'}}
    case 'is_enabled':{const t=tbl(s(a[0]));return{out:String(t.en)+'\n0 row(s) in '+sec()+' seconds'}}
    case 'drop':{const n=s(a[0]),t=tbl(n);if(t.en)throw'Table '+n+' is enabled. Disable it first.';delete T[n];return{out:'0 row(s) in '+sec(1,2)+' seconds'}}
    case 'describe':case 'desc':{const t=tbl(s(a[0]));return{out:'Table '+t.name+' is '+(t.en?'ENABLED':'DISABLED')+'\n'+t.name+'\nCOLUMN FAMILIES DESCRIPTION\n'+fdesc(t)+'\n'+Object.keys(t.fam).length+' row(s) in '+sec(.03,.12)+' seconds'}}
    case 'alter':{const t=tbl(s(a[0]));for(const x of a.slice(1)){if(!x||!x.NAME)throw'ArgumentError: alter needs {NAME => ...}';const f=t.fam[x.NAME]=t.fam[x.NAME]||{ver:1,comp:'NONE'};if(x.COMPRESSION)f.comp=String(x.COMPRESSION).toUpperCase();if(x.VERSIONS)f.ver=+x.VERSIONS}
     return{out:'Updating all regions with the new schema...\n1/1 regions updated.\nDone.\n0 row(s) in '+sec(1.5,2.2)+' seconds'}}
    default:throw"NoMethodError: undefined method `"+cmd+"' for #<Object>. Type help to see the commands."}
  }catch(e){const msg=String(e);const pref=/^(SyntaxError|NameError|NoMethodError|ArgumentError|org\.|IllegalArgument)/.test(msg)?msg:'ERROR: '+msg;return{out:pref,err:true}}
 }
 return{run,reset,snap,restore,tables:()=>T,prompt:()=>'hbase(main):'+String(cnt+1).padStart(3,'0')+':0> '};
})();

/* ================= Lab data ================= */
const SHP='[cloudera@quickstart ~]$ ';
const PROMPT={shell:SHP,sqoop:SHP,mysql:'mysql> ',hive:'hive> ',pig:'grunt> ',text:''};
const H=(task,cmd,why,x={})=>({m:'hbase',task,cmd,why,...x});
const SH=(task,cmd,why,out='',x={})=>({m:'shell',task,cmd,why,out,...x});
const SQ=(task,cmd,why,out='',x={})=>({m:'sqoop',task,cmd,why,out,...x});
const MY=(task,cmd,why,out='',x={})=>({m:'mysql',task,cmd,why,out,...x});
const HV=(task,cmd,why,out='',x={})=>({m:'hive',task,cmd,why,out,...x});
const OKQ='Query OK, 1 row affected (0.00 sec)',OK0='Query OK, 0 rows affected (0.01 sec)';
const STUDENT=["create 'student','personal'","put 'student','1','personal:name','Turki'","put 'student','1','personal:city','Muscat'","put 'student','2','personal:name','Faisal'","put 'student','2','personal:city','Sohar'"];
const EMP=["create 'employee','personal','salary'",...[['1','e001','Murshid','600','150','50'],['2','e002','Salman','700','160','60'],['3','e003','Jaifer','500','500','60']].flatMap(([r,e,n,b,h,c])=>[`put 'employee','${r}','personal:eid','${e}'`,`put 'employee','${r}','personal:name','${n}'`,`put 'employee','${r}','salary:basic','${b}'`,`put 'employee','${r}','salary:hra','${h}'`,`put 'employee','${r}','salary:cca','${c}'`])];
const SALES=["create 'SalesMaster','item'","put 'SalesMaster','1','item:itemno','101'","put 'SalesMaster','1','item:itemname','Computer'","put 'SalesMaster','1','item:amount','500'","put 'SalesMaster','2','item:itemno','102'","put 'SalesMaster','2','item:itemname','Keyboard'","put 'SalesMaster','2','item:amount','100'"];
const BANK=["create 'bankcustomer', {NAME => 'loan', VERSIONS => 5}, 'depoist'",...['visa','master','detail','rolland'].map(v=>`put 'bankcustomer','1','loan:name','${v}'`),...['10000','20000','30000','40000'].map(v=>`put 'bankcustomer','1','loan:amount','${v}'`),"put 'bankcustomer','1','depoist:name','f1'","put 'bankcustomer','1','depoist:amount','4000'","put 'bankcustomer','2','depoist:name','f2'","put 'bankcustomer','2','depoist:amount','6000'"];
const IMPORTS=['SingleColumnValueFilter','CompareFilter','BinaryComparator'].map(c=>'import org.apache.hadoop.hbase.filter.'+c);
const J=(fam,q,op,v,ex='')=>`scan 'employee', {FILTER => SingleColumnValue${ex}Filter.new(Bytes.toBytes('${fam}'), Bytes.toBytes('${q}'), CompareFilter::CompareOp.valueOf('${op}'), BinaryComparator.new(Bytes.toBytes('${v}')))}`;
const SQLOG=(what,n)=>`INFO sqoop.Sqoop: Running Sqoop version: 1.4.6-cdh5.13.0\nINFO manager.MySQLManager: Preparing to use a MySQL streaming resultset.\nINFO tool.CodeGenTool: Beginning code generation\nINFO mapreduce.${what}: Beginning ${what==='ImportJobBase'?'import':'export'}\nINFO mapreduce.Job:  map 0% reduce 0%\nINFO mapreduce.Job:  map 100% reduce 0%\nINFO mapreduce.Job: Job completed successfully\nINFO mapreduce.${what}: ${what==='ImportJobBase'?'Retrieved':'Exported'} ${n} records.`;

const MISSIONS=[
 {id:'wake',title:'Wake up the cluster',color:'#3b82f6',intro:'Fix “Can’t get master address from ZooKeeper” and “Connection refused” before every lab.',steps:[
  SH('Take HDFS out of safe mode','hadoop dfsadmin -safemode leave','HDFS starts in read-only safe mode. This turns it off.','DEPRECATED: Use of this script to execute hdfs command is deprecated.\nSafe mode is OFF'),
  SH('Restart ZooKeeper','sudo service zookeeper-server restart','HBase finds its Master through ZooKeeper, so start it first.','Restarting ZooKeeper daemon (zookeeper-server):     [  OK  ]'),
  SH('Restart the HBase Master','sudo service hbase-master restart','The Master assigns regions and handles create/drop.','Stopping HBase master daemon (hbase-master):        [  OK  ]\nStarting HBase master daemon (hbase-master):        [  OK  ]'),
  SH('Restart the Region Server','sudo service hbase-regionserver restart','The Region Server stores the data. If it is down, put fails with “Connection refused”.','Stopping HBase regionserver daemon:                 [  OK  ]\nStarting HBase regionserver daemon:                 [  OK  ]'),
  SH('Check the Master is running','sudo service hbase-master status','Wait 30–60 seconds after restarting, then check.','HBase master daemon is running                     [  OK  ]'),
  SH('Open the HBase shell','hbase shell','Everything in HBase labs is typed inside this shell.',"HBase Shell; enter 'help<RETURN>' for list of supported commands.\nType \"exit<RETURN>\" to leave the HBase Shell\nVersion 1.2.0-cdh5.13.0, rUnknown, Wed Oct  4 11:16:18 PDT 2017"),
  H('Check the cluster: you need “1 servers”','status','1 servers = the Region Server is up. 0 servers or 1 dead = restart it again.')]},
 {id:'student',title:'Student table',color:'#6366f1',intro:'Part 1: create, put, scan, get, update, delete, count, truncate, disable, enable, drop.',steps:[
  H('List all tables','list','Checks HBase works and shows existing tables.'),
  H('Create table student with column family personal','create \'student\',\'personal\'','create \'<table>\',\'<column family>\'. You need at least one family.'),
  H('Verify the new table appears','list','You should now see student.'),
  H('Row 1: name = Turki','put \'student\',\'1\',\'personal:name\',\'Turki\'','put \'<table>\',\'<row>\',\'<family:column>\',\'<value>\'. One put = one cell.'),
  H('Row 1: city = Muscat','put \'student\',\'1\',\'personal:city\',\'Muscat\'','Same row key 1, new column city.'),
  H('Row 2: name = Faisal','put \'student\',\'2\',\'personal:name\',\'Faisal\'','New row key 2.'),
  H('Row 2: city = Sohar','put \'student\',\'2\',\'personal:city\',\'Sohar\'','Four puts = 2 rows × 2 columns.'),
  H('View the whole table','scan \'student\'','scan shows every row and cell.'),
  H('Read only row 1','get \'student\',\'1\'','get returns one row at a time.'),
  H('Update row 1 city to Rustaq','put \'student\',\'1\',\'personal:city\',\'Rustaq\'','No update command: a new put on the same cell replaces it.'),
  H('Check the update','get \'student\',\'1\'','city is now Rustaq.'),
  H('Delete only the city cell of row 1','delete \'student\',\'1\',\'personal:city\'','delete removes ONE cell.'),
  H('Delete the whole row 1','deleteall \'student\',\'1\'','deleteall removes a whole ROW.'),
  H('Count the rows','count \'student\'','Only row 2 is left, so => 1.'),
  H('Empty the table but keep it','truncate \'student\'','truncate = disable + drop + recreate. Table stays, data goes.'),
  H('Disable the table','disable \'student\'','Needed before drop or changing settings.'),
  H('Try to scan the disabled table','scan \'student\'','You get ERROR: student is disabled.'),
  H('Enable it again','enable \'student\'','Now it can be read again.'),
  H('Disable it (before dropping)','disable \'student\'','Always disable first, then drop.'),
  H('Drop the table','drop \'student\'','Deletes the table completely.')]},
 {id:'employee',title:'Employee table',color:'#8b5cf6',intro:'Part 2: two column families, describe, disable and enable, then the employee data.',steps:[
  H('Create employee with families personal and salary','create \'employee\',\'personal\',\'salary\'','List every family after the table name.'),
  H('Show the table settings','describe \'employee\'','Shows VERSIONS => 1 and COMPRESSION => NONE (defaults).'),
  H('Disable employee','disable \'employee\''),
  H('Scan it while disabled','scan \'employee\'','ERROR: employee is disabled.'),
  H('Enable employee','enable \'employee\''),
  H('Row 1: eid = e001','put \'employee\',\'1\',\'personal:eid\',\'e001\''),
  H('Row 1: name = Murshid','put \'employee\',\'1\',\'personal:name\',\'Murshid\''),
  H('Row 1: basic salary = 600','put \'employee\',\'1\',\'salary:basic\',\'600\'','Note: this column is in the salary family.',{after:EMP.slice(4)}),
  H('All 15 values are loaded (the other 12 puts were done for you). Scan the table.','scan \'employee\'','3 rows: Murshid, Salman, Jaifer.')]},
 {id:'filters',title:'Filters',color:'#0ea5e9',intro:'Part 3: return only the rows or cells that match a condition.',setup:EMP,steps:[
  H('Import SingleColumnValueFilter',IMPORTS[0],'Needed before using the .new(…) style.'),
  H('Import CompareFilter',IMPORTS[1],'Gives you CompareOp (EQUAL, GREATER_OR_EQUAL…).'),
  H('Import BinaryComparator',IMPORTS[2],'Compares the bytes of the value.'),
  H('Employees whose name is EQUAL to Murshid',J('personal','name','EQUAL','Murshid'),'family personal, column name, operator EQUAL, value Murshid.'),
  H('Employees with basic salary GREATER_OR_EQUAL to 600',J('salary','basic','GREATER_OR_EQUAL','600'),'FILTER in capitals and family salary in lowercase.'),
  H('Any cell whose value is 150 (ValueFilter, binaryprefix)','scan \'employee\', {FILTER => "ValueFilter(=,\'binaryprefix:150\')"}','Returns only the matching cell, not the whole row.'),
  H('Import SingleColumnValueExcludeFilter','import org.apache.hadoop.hbase.filter.SingleColumnValueExcludeFilter'),
  H('Name = Murshid, but leave the name column out',J('personal','name','EQUAL','Murshid','Exclude'),'Exclude = same test, tested column removed from the result.')]},
 {id:'slidefilters',title:'Slide filters (SalesMaster)',color:'#7c3aed',intro:'The filter examples from slides 37–40, using the short string style.',setup:SALES.slice(0,1),steps:[
  H('Row 1: itemno = 101','put \'SalesMaster\',\'1\',\'item:itemno\',\'101\'','The SalesMaster table (family item) is already created.',{after:SALES.slice(2)}),
  H('The other 5 values are loaded. Scan SalesMaster.','scan \'SalesMaster\''),
  H('RowFilter: only row 2','scan \'SalesMaster\', {FILTER => "RowFilter(=,\'binary:2\')"}','Compares the row key.'),
  H('QualifierFilter: only the itemno column','scan \'SalesMaster\', {FILTER => "QualifierFilter(=,\'binary:itemno\')"}','Compares the column name.'),
  H('FamilyFilter: everything in family item','scan \'SalesMaster\', {FILTER => "FamilyFilter(=,\'binaryprefix:item\')"}','Compares the family name.'),
  H('ColumnRangeFilter: amount (included) to itemno (excluded)','scan \'SalesMaster\', {FILTER => "ColumnRangeFilter(\'amount\',true,\'itemno\',false)"}','min column, include?, max column, include?'),
  H('SingleColumnValueExcludeFilter: amount = 100, hide amount','scan \'SalesMaster\', {FILTER => "SingleColumnValueExcludeFilter(\'item\',\'amount\',=,\'binary:100\')"}','Row 2 comes back without its amount.')]},
 {id:'versions',title:'Versioning',color:'#14b8a6',intro:'Part 4: keep old values of a cell and read them back.',steps:[
  H('Create bankcustomer: family loan keeps 5 versions, plus family depoist','create \'bankcustomer\', {NAME => \'loan\', VERSIONS => 5}, \'depoist\'','{NAME => …, VERSIONS => 5} sets versions for that family.'),
  H('loan:name = visa','put \'bankcustomer\',\'1\',\'loan:name\',\'visa\''),
  H('loan:name = master','put \'bankcustomer\',\'1\',\'loan:name\',\'master\'','Same cell, new version.'),
  H('loan:name = detail','put \'bankcustomer\',\'1\',\'loan:name\',\'detail\''),
  H('loan:name = rolland','put \'bankcustomer\',\'1\',\'loan:name\',\'rolland\''),
  H('Show up to 5 versions of loan:name','get \'bankcustomer\',\'1\', {COLUMN => \'loan:name\', VERSIONS => 5}','Newest first.',{after:BANK.slice(5,9)}),
  H('The 4 loan:amount values are loaded. Show their versions.','get \'bankcustomer\',\'1\', {COLUMN => \'loan:amount\', VERSIONS => 5}'),
  H('Scan the table','scan \'bankcustomer\'','scan only shows the LATEST version.',{after:BANK.slice(9)}),
  H('depoist data for rows 1 and 2 is loaded. Get loan:name and depoist:name for row 1','get \'bankcustomer\',\'1\', \'loan:name\', \'depoist:name\'','Two columns from two different families.')]},
 {id:'compress',title:'Compression',color:'#06b6d4',intro:'Slide 32: compression is OFF by default. Turn it on per family.',setup:STUDENT,steps:[
  H('Disable student first','disable \'student\'','You can’t change settings of an enabled table.'),
  H('Turn on GZ compression for family personal','alter \'student\', {NAME => \'personal\', COMPRESSION => \'GZ\'}','alter changes a family’s settings.'),
  H('Enable student again','enable \'student\''),
  H('Check: COMPRESSION should now be GZ','describe \'student\''),
  H('Create student1 with SNAPPY compression from the start','create \'student1\', {NAME => \'personal\', COMPRESSION => \'SNAPPY\'}','SNAPPY = fast, the “ideal” type.')]},
 {id:'hive',title:'HBase–Hive integration',color:'#2563eb',intro:'Create a Hive table that is stored in HBase (slide 34 example).',steps:[
  SH('Terminal 1: open Hive','hive','Hive uses SQL, which analysts already know.','Logging initialized using configuration in file:/etc/hive/conf.dist/hive-log4j.properties'),
  HV('Create hivehbase4 → HBase table SalesMaster (family item)','CREATE TABLE hivehbase4(key INT, itemno INT, itemname STRING, amount INT) STORED BY \'org.apache.hadoop.hive.hbase.HBaseStorageHandler\' WITH SERDEPROPERTIES ("hbase.columns.mapping" = ":key,item:itemno,item:itemname,item:amount") TBLPROPERTIES ("hbase.table.name" = "SalesMaster");','STORED BY = handler · SERDEPROPERTIES = column mapping (:key = row key) · TBLPROPERTIES = HBase table name.','OK\nTime taken: 1.603 seconds',{effect:["create 'SalesMaster','item'"]}),
  SH('Terminal 2: open the HBase shell','hbase shell','',"HBase Shell; enter 'help<RETURN>' for list of supported commands."),
  H('Look at the table Hive created','describe \'SalesMaster\'','One family: item.'),
  H('Row 1: itemno = 101','put \'SalesMaster\',\'1\',\'item:itemno\',\'101\'','family:column must match the mapping.'),
  H('Row 1: itemname = Computer','put \'SalesMaster\',\'1\',\'item:itemname\',\'Computer\''),
  H('Row 1: amount = 500','put \'SalesMaster\',\'1\',\'item:amount\',\'500\'','',{after:SALES.slice(4)}),
  H('Row 2 is loaded. Scan SalesMaster.','scan \'SalesMaster\''),
  HV('Back in Hive: read the same data with SQL','SELECT * FROM hivehbase4;','Hive reads straight from HBase.','OK\n1\t101\tComputer\t500\n2\t102\tKeyboard\t100\nTime taken: 0.412 seconds, Fetched: 2 row(s)')]},
 {id:'sq1',title:'Sqoop 1: MySQL → Hive',color:'#0891b2',intro:'Create a MySQL table, then import it into Hive with sqoop import.',steps:[
  SH('Open MySQL (user root, password cloudera)','mysql -u root -pcloudera','No space after -p.','Welcome to the MySQL monitor.  Commands end with ; or \\g.'),
  MY('Create database bank1','create database bank1;','',OKQ),
  MY('Use it','use bank1;','','Database changed'),
  MY('Create table customer(customer_id int primary key, customer_name varchar(30))','create table bank1.customer(customer_id int primary key, customer_name varchar(30));','',OK0),
  MY('Insert 1001 Ahmed',"insert into customer values(1001, 'Ahmed');",'',OKQ),
  MY('Insert 1002 Khalid',"insert into customer values(1002, 'Khalid');",'',OKQ),
  MY('Display the records','select * from customer;','','+-------------+---------------+\n| customer_id | customer_name |\n+-------------+---------------+\n|        1001 | Ahmed         |\n|        1002 | Khalid        |\n+-------------+---------------+\n2 rows in set (0.00 sec)'),
  MY('Leave MySQL','exit','Ctrl+D also works.','Bye'),
  SH('Make the Accumulo folder','sudo mkdir /var/lib/accumulo','Stops Sqoop’s ACCUMULO_HOME warning.'),
  SH('Set ACCUMULO_HOME',"ACCUMULO_HOME='/var/lib/accumulo'"),
  SH('Export the variable','export ACCUMULO_HOME'),
  SH('Open Hive','hive','','Logging initialized using configuration in file:/etc/hive/conf.dist/hive-log4j.properties'),
  HV('Create database bank','create database bank;','','OK\nTime taken: 0.201 seconds'),
  HV('Create table bank.customer','create table bank.customer(customer_id int, customer_name varchar(30));','','OK\nTime taken: 0.152 seconds'),
  HV('Leave Hive','exit;','Ctrl+D also works.'),
  SQ('Import customer from MySQL bank1 into Hive table bank.customer, 1 mapper','sqoop import --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera --table customer --hive-import --hive-table bank.customer --m 1','--hive-import --hive-table = load into Hive · --m 1 = one mapper.',SQLOG('ImportJobBase',2)+'\nINFO hive.HiveImport: Hive import complete.'),
  SH('Open Hive to verify','hive'),
  HV('Read the imported data','select * from bank.customer;','','OK\n1001\tAhmed\n1002\tKhalid\nTime taken: 0.318 seconds, Fetched: 2 row(s)')]},
 {id:'sq2',title:'Sqoop 2: Hive → MySQL',color:'#4f46e5',intro:'Create a comma-separated Hive table, then export its files to MySQL.',steps:[
  SH('Open Hive','hive'),
  HV('Create database hivedb','create database hivedb;','','OK\nTime taken: 0.114 seconds'),
  HV('Use it','use hivedb;','','OK'),
  HV('Create department, fields terminated by comma',"create table hivedb.department(deptid int, deptname varchar(30)) row format delimited fields terminated by ',';",'Sqoop must be told the same separator later.','OK\nTime taken: 0.112 seconds'),
  HV('Insert 1, IT',"insert into hivedb.department values(1,'IT');",'','Query ID = cloudera_20261219\nOK'),
  HV('Insert 2, Engg',"insert into hivedb.department values(2,'Engg');",'','OK'),
  HV('Leave Hive','exit;'),
  SH('Open MySQL','mysql -u root -pcloudera'),
  MY('Create database testdb','create database testdb;','',OKQ),
  MY('Use it','use testdb;','','Database changed'),
  MY('Create the empty table departments(deptid int, deptname varchar(30))','create table departments(deptid int, deptname varchar(30));','Export needs the target table to exist.',OK0),
  MY('Leave MySQL','exit','','Bye'),
  SQ('Export Hive folder /user/hive/warehouse/hivedb.db/department to testdb.departments (comma separated, 1 mapper)',"sqoop export --connect jdbc:mysql://127.0.0.1:3306/testdb --username root --password cloudera --table departments --export-dir /user/hive/warehouse/hivedb.db/department --m 1 --input-fields-terminated-by ','",'--export-dir = where Hive keeps the files · --input-fields-terminated-by matches the comma.',SQLOG('ExportJobBase',2)),
  SH('Open MySQL to verify','mysql -u root -pcloudera'),
  MY('Use testdb','use testdb;','','Database changed'),
  MY('Show the exported rows','select * from departments;','','+--------+----------+\n| deptid | deptname |\n+--------+----------+\n|      1 | IT       |\n|      2 | Engg     |\n+--------+----------+\n2 rows in set (0.00 sec)')]},
 {id:'sq3',title:'Sqoop 3: HDFS file → MySQL',color:'#0d9488',intro:'Put a text file in HDFS and export it into a MySQL table.',steps:[
  SH('Open MySQL','mysql -u root -pcloudera'),
  MY('Create database db1','create database db1;','',OKQ),
  MY('Use it','use db1;','','Database changed'),
  MY('Create table staff(sid int, sname varchar(20))','create table staff(sid int, sname varchar(20));','',OK0),
  MY('Leave MySQL','exit','','Bye'),
  SH('Make HDFS folder exam','hadoop dfs -mkdir exam'),
  SH('Create staff.txt with the editor','gedit staff.txt','Type 101,salim and 102,nasser on two lines, then save.'),
  SH('Copy staff.txt into the HDFS folder exam','hadoop dfs -put staff.txt exam','The DEPRECATED message is only a warning.','DEPRECATED: Use of this script to execute hdfs command is deprecated.\nInstead use the hdfs command for it.'),
  SQ('Export exam/staff.txt into db1.staff','sqoop export --connect jdbc:mysql://127.0.0.1:3306/db1 --username root --password cloudera --table staff --export-dir exam/staff.txt','Comma is the default separator, so no extra option.',SQLOG('ExportJobBase',2)),
  SH('Open MySQL to verify','mysql -u root -pcloudera'),
  MY('Use db1','use db1;','','Database changed'),
  MY('Show the rows','select * from staff;','','+------+--------+\n| sid  | sname  |\n+------+--------+\n|  101 | salim  |\n|  102 | nasser |\n+------+--------+\n2 rows in set (0.00 sec)')]},
 {id:'templates',title:'Sqoop command templates',color:'#7c3aed',intro:'The other Sqoop commands from the Chapter 7 slides, with lab values.',steps:[
  SQ('List the MySQL databases','sqoop list-databases --connect jdbc:mysql://127.0.0.1:3306 --username root --password cloudera','No database name in the connect string.','information_schema\nbank1\ndb1\nmysql\ntestdb'),
  SQ('List the tables in bank1','sqoop list-tables --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera','list-tables has no space.','customer'),
  SQ('Import customer into HDFS folder /user/cloudera/customer with 1 mapper','sqoop import --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera --table customer --target-dir /user/cloudera/customer --m 1','--target-dir = HDFS folder for the data.',SQLOG('ImportJobBase',2)),
  SQ('Selective import: only rows where customer_id > 1001, into /user/cloudera/cust2','sqoop import --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera --table customer --where "customer_id > 1001" --target-dir /user/cloudera/cust2 --m 1','--where = only matching rows.',SQLOG('ImportJobBase',1)),
  SQ('Import ALL tables of bank1','sqoop import-all-tables --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera','',SQLOG('ImportJobBase',2)),
  SQ('Export /user/hive/warehouse/hivedb.db/department to departments, updating existing rows by deptid',"sqoop export --connect jdbc:mysql://127.0.0.1:3306/testdb --username root --password cloudera --table departments --export-dir /user/hive/warehouse/hivedb.db/department --update-key deptid --input-fields-terminated-by ','",'--update-key = update rows that already exist.',SQLOG('ExportJobBase',2)),
  SQ('Same export as an upsert (update + insert new rows)',"sqoop export --connect jdbc:mysql://127.0.0.1:3306/testdb --username root --password cloudera --table departments --export-dir /user/hive/warehouse/hivedb.db/department --update-key deptid --update-mode allowinsert --input-fields-terminated-by ','",'allowinsert is ONE word.',SQLOG('ExportJobBase',2))]},
 {id:'fix',title:'Fix the mistakes',color:'#e11d48',intro:'Each command has a mistake from the sheets or a common error. Correct it, then press Enter.',setup:[...STUDENT,...EMP],steps:[
  H('This won’t work: fix the get command','get \'student\',\'1\'','The command is lowercase, and the row key goes inside the quotes.',{start:"Get 'student', 'row'1"}),
  H('Table names are case sensitive: fix it','disable \'student\'','The table is student, not Student.',{start:"disable 'Student'"}),
  H('create needs a column family: fix it','create \'student2\',\'personal\'','Add at least one family after the name.',{start:"create 'student2'"}),
  H('This filter is ignored and returns every row. Fix it.',J('salary','basic','GREATER_OR_EQUAL','600'),'FILTER must be capitals, family is lowercase salary.',{start:"scan 'employee', {Filter => SingleColumnValueFilter.new(Bytes.toBytes('Salary'), Bytes.toBytes('basic'), CompareFilter::CompareOp.valueOf('GREATER_OR_EQUAL'), BinaryComparator.new(Bytes.toBytes('600')))}",pre:IMPORTS}),
  H('This put stores Itemno with an empty column, so Hive can’t see it. Fix it.','put \'Sales_master\',\'1\',\'Itemno:Itemno\',\'101\'','Use family:column to match the Hive mapping.',{start:"put 'Sales_master','1','Itemno','101'",pre:["create 'Sales_master','Itemno','Name','Amount'"]}),
  HV('Fix the Hive keyword',"create table hivedb.department(deptid int, deptname varchar(30)) row format delimited fields terminated by ',';",'filde → fields.','OK',{start:"create table hivedb.department(deptid int, deptname varchar(30)) row format delimited filde terminated by ',';"}),
  SQ('Fix the target directory option','sqoop import --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera --table customer --target-dir /user/cloudera/customer --m 1','--target-dir is one word with a hyphen.',SQLOG('ImportJobBase',2),{start:'sqoop import --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera --table customer --target –dir /user/cloudera/customer --m 1'}),
  SQ('Fix the upsert mode',"sqoop export --connect jdbc:mysql://127.0.0.1:3306/testdb --username root --password cloudera --table departments --export-dir /user/hive/warehouse/hivedb.db/department --update-key deptid --update-mode allowinsert --input-fields-terminated-by ','",'allowinsert is one word.',SQLOG('ExportJobBase',2),{start:"sqoop export --connect jdbc:mysql://127.0.0.1:3306/testdb --username root --password cloudera --table departments --export-dir /user/hive/warehouse/hivedb.db/department --update-key deptid --update-mode allow insert --input-fields-terminated-by ','"}),
  SQ('Fix the list command','sqoop list-tables --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera','lowercase sqoop, no space in list-tables.','customer',{start:'Sqoop list- tables --connect jdbc:mysql://127.0.0.1:3306/bank1 --username root --password cloudera'})]}
];
MISSIONS.forEach(M=>M.steps.forEach((s,i)=>{s.key=M.id+'-'+i;s.mid=M.id}));

/* ================= Lab machine: Linux + HDFS + HBase + Hive + MySQL + Sqoop ================= */
function makeLab(KEY){
 const NOW=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())};
 const tsec=(a=.05,b=.4)=>(a+Math.random()*(b-a)).toFixed(3);
 const HOME='/home/cloudera',HHOME='/user/cloudera',WH='/user/hive/warehouse';
 const fresh=()=>({fs:{[HOME]:{d:1}},cwd:HOME,env:{},hdfs:{'/':{d:1},'/user':{d:1},[HHOME]:{d:1},'/user/hive':{d:1},[WH]:{d:1},'/tmp':{d:1}},
  svc:{'zookeeper-server':1,'hbase-master':1,'hbase-regionserver':1,'hive-server2':1,'hive-metastore':1,'mysqld':1,'hadoop-hdfs-namenode':1,'hadoop-hdfs-datanode':1},safe:false,
  my:{information_schema:{sys:1,t:{}},mysql:{sys:1,t:{}},performance_schema:{sys:1,t:{}}},hv:{default:{t:{}}}});
 let S=fresh();
 const SVCNAME={'zookeeper-server':'ZooKeeper daemon (zookeeper-server)','hbase-master':'HBase master daemon (hbase-master)','hbase-regionserver':'HBase regionserver daemon (hbase-regionserver)','hive-server2':'Hive Server2 (hive-server2)','hive-metastore':'Hive Metastore (hive-metastore)','mysqld':'MySQL (mysqld)','hadoop-hdfs-namenode':'Hadoop namenode','hadoop-hdfs-datanode':'Hadoop datanode'};
 const save=()=>{if(!KEY)return;try{localStorage.setItem(KEY,JSON.stringify({S,H:HB.snap()}))}catch(e){}};
 const load=()=>{if(!KEY)return;try{const o=JSON.parse(localStorage.getItem(KEY));if(o&&o.S){S=Object.assign(fresh(),o.S);if(o.H)HB.restore(o.H)}}catch(e){}};
 const reset=()=>{S=fresh();HB.reset();save()};

 /* ---------- paths ---------- */
 function norm(p){const out=[];for(const x of p.split('/')){if(!x||x==='.')continue;if(x==='..')out.pop();else out.push(x)}return'/'+out.join('/')}
 const lp=p=>norm(p.startsWith('~')?HOME+p.slice(1):p.startsWith('/')?p:S.cwd+'/'+p);
 const hp=p=>{p=p.replace(/^hdfs:\/\/[^/]+(:\d+)?/,'');return norm(p.startsWith('/')?p:HHOME+'/'+p)};
 const parent=p=>p.slice(0,p.lastIndexOf('/'))||'/';
 const base=p=>p.slice(p.lastIndexOf('/')+1);

 /* ---------- hive warehouse (virtual HDFS) ---------- */
 const whDir=(db,t)=>db==='default'?WH+'/'+t:WH+'/'+db+'.db/'+t;
 const enc=v=>v==null?'\\N':String(v);
 const jhash=v=>{if(v==null)return 0;if(typeof v==='number'&&Number.isInteger(v))return v|0;let h=0;for(const ch of String(v))h=(Math.imul(31,h)+ch.charCodeAt(0))|0;return h};
 const bucketOf=(v,n)=>((jhash(v)&0x7fffffff)%n);
 function tDir(db,t,T){return T.loc?hp(T.loc):whDir(db,t)}
 function nData(T){return T.cols.length-(T.part?T.part.length:0)}
 function partVals(T){if(!T.part)return[];const k=T.cols.length-T.part.length;const seen=new Map();for(const r of T.rows){const key=T.part.map((p,i)=>p+'='+enc(r[k+i])).join('/');if(!seen.has(key))seen.set(key,1)}return[...seen.keys()].sort()}
 function rowsIn(T,pv){if(!T.part)return T.rows;const k=T.cols.length-T.part.length;return T.rows.filter(r=>T.part.map((p,i)=>p+'='+enc(r[k+i])).join('/')===pv)}
 function fileList(T,rows){if(T.hbase||!rows.length)return[];if(T.buckets&&T.bfilled){const n=T.buckets.n;return Array.from({length:n},(_,i)=>'00000'+i+'_0')}return['000000_0']}
 function fileRows(T,rows,f){if(T.buckets&&T.bfilled){const b=+f.slice(0,6);const ci=T.cols.findIndex(c=>c.n.toLowerCase()===T.buckets.by.toLowerCase());let rs=rows.filter(r=>bucketOf(r[ci],T.buckets.n)===b);if(T.buckets.sort){const si=T.cols.findIndex(c=>c.n.toLowerCase()===T.buckets.sort.c.toLowerCase());rs=rs.slice().sort((a,c)=>(a[si]<c[si]?-1:a[si]>c[si]?1:0)*(T.buckets.sort.d?-1:1))}return rs}return rows}
 function hiveFileText(T,rows){const dl=T.delim??'\u0001';const k=nData(T);return rows.map(r=>r.slice(0,k).map(enc).join(dl)).join('\n')+(rows.length?'\n':'')}
 function hiveAt(path){for(const db in S.hv)for(const t in S.hv[db].t){const T=S.hv[db].t[t];if(T.hbase)continue;const d=tDir(db,t,T);if(path===d)return{db,t,T,dir:1};if(!path.startsWith(d+'/'))continue;const rest=path.slice(d.length+1).split('/');
   if(T.part){const pv=partVals(T).find(x=>rest.slice(0,T.part.length).join('/')===x);if(!pv)continue;const tail=rest.slice(T.part.length);if(!tail.length)return{db,t,T,dir:1,pv};const rs=rowsIn(T,pv);if(tail.length===1&&fileList(T,rs).includes(tail[0]))return{db,t,T,file:tail[0],pv};continue}
   if(rest.length===1&&fileList(T,T.rows).includes(rest[0]))return{db,t,T,file:rest[0]}}return null}
 function hiveFile(h){const rs=h.pv?rowsIn(h.T,h.pv):h.T.rows;return hiveFileText(h.T,fileRows(h.T,rs,h.file))}
 function hdfsList(path){const kids=new Map();
  for(const k in S.hdfs)if(k!==path&&parent(k)===path)kids.set(base(k),S.hdfs[k]);
  if(path===WH){for(const db in S.hv){if(db==='default'){for(const t in S.hv.default.t)if(!S.hv.default.t[t].loc&&!S.hv.default.t[t].hbase)kids.set(t,{d:1})}else kids.set(db+'.db',{d:1})}}
  const m=new RegExp('^'+WH.replace(/\//g,'\\/')+'\\/(\\w+)\\.db$').exec(path);if(m&&S.hv[m[1]])for(const t in S.hv[m[1]].t)if(!S.hv[m[1]].t[t].loc&&!S.hv[m[1]].t[t].hbase)kids.set(t,{d:1});
  const h=hiveAt(path);
  if(h&&h.dir){const T=h.T;if(T.part&&!h.pv){for(const pv of partVals(T)){kids.set(pv.split('/')[0],{d:1})}}else{const rs=h.pv?rowsIn(T,h.pv):T.rows;for(const f of fileList(T,rs))kids.set(f,{c:hiveFileText(T,fileRows(T,rs,f))})}}
  return kids}
 function hdfsIsDir(p){if(S.hdfs[p])return!!S.hdfs[p].d;if(p===WH)return true;const m=new RegExp('^'+WH+'/(\\w+)\\.db$').exec(p);if(m&&S.hv[m[1]])return true;const h=hiveAt(p);return!!(h&&h.dir)}
 function hdfsRead(p){if(S.hdfs[p]&&!S.hdfs[p].d)return S.hdfs[p].c;const h=hiveAt(p);if(h&&h.file)return hiveFile(h);return null}
 function hdfsFilesUnder(p){if(!hdfsIsDir(p)){const c=hdfsRead(p);return c==null?null:[c]}return[...hdfsList(p)].filter(([n,v])=>!v.d&&!n.startsWith('_')).map(([n])=>hdfsRead(p+'/'+n)).filter(x=>x!=null)}
 const exists=p=>p in S.hdfs||hdfsIsDir(p)||hdfsRead(p)!=null;

 /* ---------- small shell helpers ---------- */
 function argv(line){const a=[];let cur='',q=null,has=false;for(const ch of line){if(q){if(ch===q)q=null;else cur+=ch;continue}if(ch==="'"||ch==='"'){q=ch;has=true;continue}if(/\s/.test(ch)){if(cur||has)a.push(cur);cur='';has=false;continue}cur+=ch}if(cur||has)a.push(cur);return a}
 const expand=s=>s.replace(/\$\{?(\w+)\}?/g,(m,v)=>S.env[v]??'');
 const svcUp=n=>!!S.svc[n];

 /* ================= SQL engine (MySQL + Hive) ================= */
 function lex(s){const t=[];let i=0;while(i<s.length){const c=s[i];
  if(/\s/.test(c)){i++;continue}
  if(c==='-'&&s[i+1]==='-'){while(i<s.length&&s[i]!=='\n')i++;continue}
  if(c==="'"||c==='"'){let j=i+1,o='';while(j<s.length&&s[j]!==c){if(s[j]==='\\'&&j+1<s.length){o+=s[j+1];j+=2;continue}o+=s[j++]}if(j>=s.length)throw{near:s.slice(i)};t.push({k:'s',v:o,at:i});i=j+1;continue}
  if(c==='`'){const j=s.indexOf('`',i+1);if(j<0)throw{near:s.slice(i)};t.push({k:'i',v:s.slice(i+1,j),at:i});i=j+1;continue}
  let m=/^\d+(\.\d+)?/.exec(s.slice(i));if(m){t.push({k:'n',v:+m[0],at:i});i+=m[0].length;continue}
  m=/^[A-Za-z_][\w$]*(\.[A-Za-z_][\w$]*)?/.exec(s.slice(i));if(m){t.push({k:'i',v:m[0],at:i});i+=m[0].length;continue}
  m=/^(<=|>=|<>|!=|=|<|>|\(|\)|,|\*|\.|-|\+)/.exec(s.slice(i));if(m){t.push({k:'p',v:m[0],at:i});i+=m[0].length;continue}
  throw{near:s.slice(i)}}return t}
 const NUMT=/^(tinyint|smallint|int|integer|bigint|float|double|decimal|numeric|real)$/i;
 function coerce(v,ty){if(v==null)return null;if(NUMT.test(ty)){const n=Number(v);return isNaN(n)?null:n}if(/^boolean$/i.test(ty))return/^(true|1)$/i.test(String(v));return String(v)}

 function SQL(dialect,text,want){
  const my=dialect==='mysql';const ctx=my?S.my:S.hv;const cur=()=>my?S.mydb:S.hvdb||'default';
  const t=lex(text);let p=0;
  const pk=(o=0)=>t[p+o];const isK=(w,o=0)=>pk(o)&&pk(o).k==='i'&&pk(o).v.toUpperCase()===w;const isP=(v,o=0)=>pk(o)&&pk(o).k==='p'&&pk(o).v===v;
  const near=()=>pk()?text.slice(pk().at):'';
  const syn=()=>{throw{near:near()||text.slice(-12)}};
  const K=w=>{if(!isK(w))syn();p++};const Pn=v=>{if(!isP(v))syn();p++};const opt=w=>isK(w)?(p++,true):false;
  const ident=()=>{const x=pk();if(!x||x.k!=='i')syn();p++;return x.v};
  const val=()=>{const x=pk();if(!x)syn();if(x.k==='s'||x.k==='n'){p++;return x.v}if(isP('-')&&pk(1)&&pk(1).k==='n'){p+=2;return-pk(-1).v}if(isK('NULL')){p++;return null}if(isK('TRUE')||isK('FALSE')){p++;return x.v.toUpperCase()==='TRUE'}syn()};
  const E=(code,state,msg)=>{throw{err:my?`ERROR ${code} (${state}): ${msg}`:msg}};
  const lc=x=>my?x:String(x).toLowerCase();
  const dbOf=name=>{name=lc(name);let db=cur(),tn=name;if(name.includes('.'))[db,tn]=name.split('.');return{db,tn}};
  const needDb=db=>{if(my&&!db)E(1046,'3D000','No database selected');if(!ctx[db])my?E(1049,'42000',`Unknown database '${db}'`):E(0,0,`FAILED: SemanticException [Error 10072]: Database does not exist: ${db}`);return ctx[db]};
  const getT=name=>{const{db,tn}=dbOf(name);if(my&&!db)E(1046,'3D000','No database selected');const D=ctx[db];const T=D&&D.t[tn];if(!T)my?E(1146,'42S02',`Table '${db}.${tn}' doesn't exist`):E(0,0,`FAILED: SemanticException [Error 10001]: Line 1:${Math.max(0,text.indexOf(name))} Table not found '${name}'`);return{db,tn,T}};
  const okMy=(n,extra='')=>`Query OK, ${n} row${n===1?'':'s'} affected (0.0${Math.floor(Math.random()*9)} sec)${extra}`;
  const okHv=(pre='')=>`${pre}OK\nTime taken: ${tsec()} seconds`;
  const MR=(stages=1)=>`Query ID = cloudera_20270603${Date.now()%100000}_${Math.floor(Math.random()*9e4)}\nTotal jobs = ${stages}\nLaunching Job 1 out of ${stages}\nStarting Job = job_1766300000000_00${10+Math.floor(Math.random()*80)}\nHadoop job information for Stage-1: number of mappers: 1; number of reducers: ${stages>1?1:0}\nStage-1 map = 0%,  reduce = 0%\nStage-1 map = 100%,  reduce = ${stages>1?'100':'0'}%, Cumulative CPU 1.42 sec\nMapReduce Jobs Launched:\nStage-Stage-1: Map: 1   Cumulative CPU: 1.42 sec   HDFS Read: 3801 HDFS Write: 95 SUCCESS\n`;
  const rowsOf=T=>{if(T.loc&&!T.hbase){const d=hp(T.loc);const ex=Object.keys(S.hdfs).filter(k=>parent(k)===d&&!S.hdfs[k].d).map(k=>S.hdfs[k].c).join('').split('\n').filter(Boolean).map(l=>{const f=l.split(T.delim??'\u0001');return T.cols.map((c,i)=>f[i]==null||f[i]==='\\N'?null:coerce(f[i],c.ty))});return ex.concat(T.rows)}if(!T.hbase)return T.rows;const HT=HB.tables()[T.hbase.table];if(!HT)return[];return Object.keys(HT.rows).sort().map(rk=>T.hbase.map.map((m,i)=>{if(m===':key')return coerce(rk,T.cols[i].ty);const c=HT.rows[rk][m.includes(':')?m:m+':'];return c&&c.length?coerce(c[0].v,T.cols[i].ty):null})).filter(r=>r.some((v,i)=>i&&v!=null))};
  const AGG=new Set(['COUNT','SUM','AVG','MIN','MAX']);
  /* ---------- expressions ---------- */
  function prim(){const x=pk();if(!x)syn();
   if(isP('(')){p++;const e=expr();Pn(')');return e}
   if(isP('*')){p++;return{star:1}}
   if(isP('-')&&pk(1)&&pk(1).k==='n'){p+=2;return{lit:-pk(-1).v}}
   if(x.k==='s'||x.k==='n'){p++;return{lit:x.v,src:x.k==='s'?`'${x.v}'`:String(x.v)}}
   if(isK('NULL')){p++;return{lit:null}}if(isK('TRUE')||isK('FALSE')){p++;return{lit:x.v.toUpperCase()==='TRUE'}}
   if(x.k==='i'&&isP('(',1)){const fn=x.v.toUpperCase();const st=x.at;p+=2;const args=[];let dis=false;if(opt('DISTINCT'))dis=true;if(!isP(')')){for(;;){args.push(isP('*')?(p++,{star:1}):expr());if(isP(',')){p++;continue}break}}Pn(')');return{fn,args,dis,src:text.slice(st,pk(-1).at+1)}}
   if(x.k==='i'){p++;return{c:x.v,src:x.v}}
   syn()}
  function term(){let a=prim();while(isP('*')||isP('/')){const op=pk().v;p++;const b=prim();a={op,a,b,src:(a.src||'')+op+(b.src||'')}}return a}
  function expr(){let a=term();while(isP('+')||(isP('-'))){const op=pk().v;p++;const b=term();a={op,a,b,src:(a.src||'')+op+(b.src||'')}}return a}
  function pred(){if(isK('NOT')){p++;return{not:pred()}}
   if(isP('(')){const save=p;p++;try{const c=orC();if(isP(')')){p++;return c}}catch(e){if(!e||e.near==null)throw e}p=save}
   const l=expr();let neg=false;
   if(isK('IS')){p++;neg=opt('NOT');K('NULL');return{isnull:l,neg}}
   if(isK('NOT')&&(isK('IN',1)||isK('BETWEEN',1)||isK('LIKE',1))){p++;neg=true}
   if(isK('BETWEEN')){p++;const a=expr();K('AND');const b=expr();return{between:l,a,b,neg}}
   if(isK('IN')){p++;Pn('(');const list=[];for(;;){list.push(expr());if(isP(',')){p++;continue}break}Pn(')');return{inl:l,list,neg}}
   if(isK('LIKE')){p++;return{like:l,pat:expr(),neg}}
   const x=pk();if(!x||x.k!=='p'||!['=','!=','<>','<','>','<=','>='].includes(x.v))syn();p++;return{cmp:x.v,l,r:expr()}}
  function andC(){let a=pred();while(isK('AND')){p++;a={and:[a,pred()]}}return a}
  function orC(){let a=andC();while(isK('OR')){p++;a={or:[a,andC()]}}return a}
  /* ---------- evaluation ---------- */
  function colIdx(cols,name){const n=String(name);if(n.includes('.')){const[q,c]=n.split('.');const i=cols.findIndex(x=>x.q&&x.q.toLowerCase()===q.toLowerCase()&&x.n.toLowerCase()===c.toLowerCase());if(i<0)badCol(cols,n);return i}
   const hits=cols.map((x,i)=>x.n.toLowerCase()===n.toLowerCase()?i:-1).filter(i=>i>=0);if(!hits.length)badCol(cols,n);if(hits.length>1&&cols.some(c=>c.q))my?E(1052,'23000',`Column '${n}' in field list is ambiguous`):E(0,0,`FAILED: SemanticException Column ${n} Found in more than One Tables/Subqueries`);return hits[0]}
  function badCol(cols,n){my?E(1054,'42S22',`Unknown column '${n}' in 'field list'`):E(0,0,`FAILED: SemanticException [Error 10004]: Line 1:7 Invalid table alias or column reference '${n}': (possible column names are: ${cols.map(c=>(c.q?c.q+'.':'')+c.n).join(', ')})`)}
  const num=v=>v==null||v===''?null:(typeof v==='number'?v:(isNaN(Number(v))?null:Number(v)));
  function ev(e,cx){if('lit' in e)return e.lit;if(e.star)return'*';if(e.c!=null)return cx.row?cx.row[colIdx(cx.cols,e.c)]:(cx.group&&cx.group[0]?cx.group[0][colIdx(cx.cols,e.c)]:null);
   if(e.op){const a=num(ev(e.a,cx)),b=num(ev(e.b,cx));if(a==null||b==null)return null;return e.op==='+'?a+b:e.op==='-'?a-b:e.op==='*'?a*b:b===0?null:a/b}
   if(e.fn){const F=e.fn;if(AGG.has(F)){const rs=cx.group||(cx.row?[cx.row]:[]);const a=e.args[0]||{star:1};
     if(F==='COUNT'&&a.star)return rs.length;let vs=rs.map(r=>ev(a,{row:r,cols:cx.cols})).filter(v=>v!=null);if(e.dis)vs=[...new Set(vs)];
     if(F==='COUNT')return vs.length;const ns=vs.map(Number).filter(v=>!isNaN(v));if(F==='MAX'||F==='MIN'){if(!vs.length)return null;const allNum=vs.every(v=>typeof v==='number');const s=allNum?ns:vs.map(String);return s.reduce((x,y)=>F==='MAX'?(y>x?y:x):(y<x?y:x))}
     if(!ns.length)return null;const sum=ns.reduce((x,y)=>x+y,0);return F==='SUM'?sum:{dbl:sum/ns.length}}
    const v=e.args.map(a=>{const r=ev(a,cx);return r&&r.dbl!=null?r.dbl:r});
    switch(F){case'ROUND':{if(v[0]==null)return null;const d=v[1]||0;const f=Math.pow(10,d);return{dbl:Math.round(Number(v[0])*f)/f}}case'UPPER':case'UCASE':return v[0]==null?null:String(v[0]).toUpperCase();case'LOWER':case'LCASE':return v[0]==null?null:String(v[0]).toLowerCase();
     case'CONCAT':return v.some(x=>x==null)?null:v.join('');case'LENGTH':return v[0]==null?null:String(v[0]).length;case'TRIM':return v[0]==null?null:String(v[0]).trim();case'SUBSTR':case'SUBSTRING':{if(v[0]==null)return null;const s=String(v[0]);const st=v[1]>0?v[1]-1:v[1]<0?s.length+v[1]:0;return v[2]!=null?s.substr(st,v[2]):s.slice(st)}
     case'YEAR':return v[0]==null?null:+String(v[0]).slice(0,4);case'MONTH':return v[0]==null?null:+String(v[0]).slice(5,7);case'DAY':return v[0]==null?null:+String(v[0]).slice(8,10);case'TO_DATE':return v[0]==null?null:String(v[0]).slice(0,10);case'ABS':return v[0]==null?null:Math.abs(v[0])}
    my?E(1305,'42000',`FUNCTION ${F.toLowerCase()} does not exist`):E(0,0,`FAILED: SemanticException [Error 10011]: Line 1:7 Invalid function '${F.toLowerCase()}'`)}
   syn()}
  const unw=v=>v&&v.dbl!=null?v.dbl:v;
  function tst(c,cx){if(c.and)return tst(c.and[0],cx)&&tst(c.and[1],cx);if(c.or)return tst(c.or[0],cx)||tst(c.or[1],cx);if(c.not)return!tst(c.not,cx);
   if(c.isnull){const v=unw(ev(c.isnull,cx));return c.neg?v!=null:v==null}
   const cmp=(a,b)=>{if(a==null||b==null)return null;if(typeof a==='number'||typeof b==='number'){const x=Number(a),y=Number(b);if(isNaN(x)||isNaN(y))return String(a)<String(b)?-1:String(a)>String(b)?1:0;return x<y?-1:x>y?1:0}return String(a)<String(b)?-1:String(a)>String(b)?1:0};
   if(c.between){const v=unw(ev(c.between,cx)),r1=cmp(v,unw(ev(c.a,cx))),r2=cmp(v,unw(ev(c.b,cx)));if(r1==null||r2==null)return false;const r=r1>=0&&r2<=0;return c.neg?!r:r}
   if(c.inl){const v=unw(ev(c.inl,cx));if(v==null)return false;const r=c.list.some(x=>cmp(v,unw(ev(x,cx)))===0);return c.neg?!r:r}
   if(c.like){const v=unw(ev(c.like,cx));if(v==null)return false;const re=new RegExp('^'+String(unw(ev(c.pat,cx))).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/%/g,'.*').replace(/_/g,'.')+'$',my?'is':'s');const r=re.test(String(v));return c.neg?!r:r}
   const r=cmp(unw(ev(c.l,cx)),unw(ev(c.r,cx)));if(r==null)return false;return{'=':r===0,'!=':r!==0,'<>':r!==0,'<':r<0,'>':r>0,'<=':r<=0,'>=':r>=0}[c.cmp]}
  const hasAgg=e=>!!e&&(e.fn&&AGG.has(e.fn)||(e.op&&(hasAgg(e.a)||hasAgg(e.b)))||(e.fn&&e.args.some(hasAgg)));
  const fmt=v=>v==null?'NULL':v.dbl!=null?(Number.isInteger(v.dbl)?v.dbl.toFixed(1):String(+v.dbl.toFixed(10))):typeof v==='boolean'?String(v):v;
  const fmtMy=v=>v==null?null:v.dbl!=null?v.dbl.toFixed(4):v;
  const KW=new Set(['JOIN','INNER','LEFT','RIGHT','FULL','OUTER','WHERE','GROUP','ORDER','LIMIT','ON','HAVING','TABLESAMPLE','CLUSTER','SORT','DISTRIBUTE','UNION','CROSS']);
  function tref(){const name=ident();const{T}=getT(name);let al=null;if(opt('AS'))al=ident();else if(pk()&&pk().k==='i'&&!KW.has(pk().v.toUpperCase()))al=ident();const q=al||dbOf(name).tn;
   let rows=rowsOf(T);if(isK('TABLESAMPLE')){p++;Pn('(');K('BUCKET');const x=val();K('OUT');K('OF');const y=val();let on=T.buckets?T.buckets.by:null;if(opt('ON'))on=ident();Pn(')');if(!on)E(0,0,'FAILED: SemanticException [Error 10149]: TABLESAMPLE needs a column (ON col) for a table that is not bucketed');const ci=T.cols.findIndex(c=>c.n.toLowerCase()===on.toLowerCase());rows=rows.filter(r=>bucketOf(r[ci],y)===x-1)}
   return{T,cols:T.cols.map(c=>({...c,q})),rows}}
  function selectQ(){K('SELECT');const dist=opt('DISTINCT');const items=[];
   for(;;){const e=expr();let as=null;if(opt('AS'))as=ident();else if(pk()&&pk().k==='i'&&!isK('FROM')&&!KW.has(pk().v.toUpperCase()))as=ident();items.push({e,as});if(isP(',')){p++;continue}break}
   if(!pk()){const r=items.map(i=>ev(i.e,{row:[],cols:[]}));return{head:items.map(i=>i.as||i.e.src),out:[r],mr:false}}
   K('FROM');let L=tref();let cols=L.cols,rows=L.rows,mr=false,stages=1;
   for(;;){let kind=null;if(isK('JOIN')){kind='inner';p++}else if(isK('INNER')){p++;K('JOIN');kind='inner'}else if(isK('LEFT')||isK('RIGHT')||isK('FULL')){kind=pk().v.toLowerCase();p++;opt('OUTER');K('JOIN')}else if(isK('CROSS')){p++;K('JOIN');kind='cross'}if(!kind)break;
    const R=tref();let on=null;if(kind!=='cross'){K('ON');on=orC()}const nc=cols.concat(R.cols);const out=[];const usedR=new Set();
    for(const a of rows){let hit=false;R.rows.forEach((b,j)=>{const row=a.concat(b);if(!on||tst(on,{row,cols:nc})){out.push(row);hit=true;usedR.add(j)}});if(!hit&&(kind==='left'||kind==='full'))out.push(a.concat(R.cols.map(()=>null)))}
    if(kind==='right'||kind==='full')R.rows.forEach((b,j)=>{if(!usedR.has(j))out.push(cols.map(()=>null).concat(b))});
    cols=nc;rows=out;mr=true;stages=Math.max(stages,1)}
   if(opt('WHERE')){const w=orC();rows=rows.filter(r=>tst(w,{row:r,cols}))}
   if(want==='rows')return rows;
   let gb=null,hv=null,ob=[],lim=null;
   if(isK('GROUP')){p++;K('BY');gb=[];for(;;){gb.push(expr());if(isP(',')){p++;continue}break}}
   if(opt('HAVING'))hv=orC();
   if(isK('ORDER')||isK('SORT')){p++;K('BY');for(;;){const e=expr();let d=false;if(opt('DESC'))d=true;else opt('ASC');ob.push({e,d});if(isP(',')){p++;continue}break}}
   if(opt('LIMIT'))lim=val();
   if(pk())syn();
   const agg=items.some(i=>hasAgg(i.e))||(hv&&true);
   const star=items.findIndex(i=>i.e.star);
   const head=[];items.forEach((i,k)=>{if(i.e.star)cols.forEach(c=>head.push(c.n));else head.push(i.as||(i.e.c?String(i.e.c).split('.').pop():my?i.e.src:'_c'+k))});
   let outs=[];
   if(agg||gb){if(star>=0&&gb)E(0,0,'FAILED: SemanticException [Error 10025]: Expression not in GROUP BY key');
    const groups=new Map();if(gb){for(const r of rows){const k=JSON.stringify(gb.map(g=>unw(ev(g,{row:r,cols}))));if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}}else groups.set('all',rows);
    let keys=[...groups.keys()];if(gb&&!my)keys.sort((a,b)=>{const x=JSON.parse(a),y=JSON.parse(b);for(let i=0;i<x.length;i++){if(x[i]===y[i])continue;if(x[i]==null)return-1;if(y[i]==null)return 1;return x[i]<y[i]?-1:1}return 0});
    for(const k of keys){const g=groups.get(k);const cx={group:g,cols};if(hv&&!tst(hv,cx))continue;outs.push({cx,v:items.map(i=>ev(i.e,cx))})}mr=true;stages=2}
   else{for(const r of rows){const cx={row:r,cols};const v=[];items.forEach(i=>{if(i.e.star)v.push(...r);else v.push(ev(i.e,cx))});outs.push({cx,v})}}
   if(dist){const seen=new Set();outs=outs.filter(o=>{const k=JSON.stringify(o.v);if(seen.has(k))return false;seen.add(k);return true})}
   if(ob.length){const keyOf=(o,e)=>{if(e.c){const j=head.findIndex(h=>h.toLowerCase()===String(e.c).toLowerCase());const ii=items.findIndex(i=>i.as&&i.as.toLowerCase()===String(e.c).toLowerCase());if(ii>=0)return unw(o.v[ii]);if(j>=0&&star<0)return unw(o.v[j])}return unw(ev(e,o.cx))};
    outs.sort((a,b)=>{for(const{e,d}of ob){const x=keyOf(a,e),y=keyOf(b,e);if(x===y)continue;if(x==null)return d?1:-1;if(y==null)return d?-1:1;const r=(typeof x==='number'&&typeof y==='number')?x-y:(String(x)<String(y)?-1:1);return d?-r:r}return 0});mr=true;stages=Math.max(stages,2)}
   if(lim!=null)outs=outs.slice(0,lim);
   return{head,out:outs.map(o=>o.v),mr,stages,agg}}
  // ---- statements ----
  if(isK('SET')){p++;if(my){while(pk())p++;return okMy(0)}if(!pk()){return Object.entries(S.hset||{}).map(([k,v])=>k+'='+v).join('\n')}const st=pk().at;while(pk()&&!isP('='))p++;const key=text.slice(st,pk()?pk().at:undefined).trim();let v='';if(isP('=')){v=text.slice(pk().at+1).trim()}S.hset=S.hset||{};S.hset[key.toLowerCase()]=String(v).toLowerCase();return''}
  if(isK('SHOW')){p++;
   if(opt('DATABASES')||opt('SCHEMAS')){if(pk())syn();const n=Object.keys(ctx).sort();return my?myTab(['Database'],n.map(x=>[x]))+`\n${n.length} rows in set (0.00 sec)`:'OK\n'+n.join('\n')+`\nTime taken: ${tsec()} seconds, Fetched: ${n.length} row(s)`}
   if(opt('TABLES')){let db=cur();if(opt('IN')||opt('FROM'))db=lc(ident());if(pk())syn();const D=needDb(db);const n=Object.keys(D.t).sort();
    return my?(n.length?myTab(['Tables_in_'+db],n.map(x=>[x]))+`\n${n.length} row${n.length>1?'s':''} in set (0.00 sec)`:'Empty set (0.00 sec)'):'OK\n'+n.map(x=>x+'\n').join('')+`Time taken: ${tsec()} seconds, Fetched: ${n.length} row(s)`}
   if(!my&&opt('PARTITIONS')){const nm=ident();if(pk())syn();const{T}=getT(nm);if(!T.part)E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. Table ${nm} is not a partitioned table`);const pv=partVals(T);return'OK\n'+pv.map(x=>x+'\n').join('')+`Time taken: ${tsec()} seconds, Fetched: ${pv.length} row(s)`}
   syn()}
  if(isK('USE')){p++;const db=lc(ident());if(pk())syn();needDb(db);if(my)S.mydb=db;else S.hvdb=db;return my?'Database changed':okHv()}
  if(isK('CREATE')&&(isK('DATABASE',1)||isK('SCHEMA',1))){p+=2;let ine=false;if(isK('IF')){p++;K('NOT');K('EXISTS');ine=true}const db=lc(ident());while(pk()&&(isK('COMMENT')||isK('LOCATION'))){p++;val()}if(pk())syn();
   if(ctx[db]){if(ine)return my?okMy(1,'\n1 warning'):okHv();my?E(1007,'HY000',`Can't create database '${db}'; database exists`):E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. Database ${db} already exists`)}
   ctx[db]={t:{}};return my?okMy(1):okHv()}
  if(isK('DROP')&&(isK('DATABASE',1)||isK('SCHEMA',1))){p+=2;let ie=false;if(isK('IF')){p++;K('EXISTS');ie=true}const db=lc(ident());const casc=opt('CASCADE');opt('RESTRICT');if(pk())syn();
   if(!ctx[db]){if(ie)return my?okMy(0):okHv();my?E(1008,'HY000',`Can't drop database '${db}'; database doesn't exist`):E(0,0,`FAILED: SemanticException [Error 10072]: Database does not exist: ${db}`)}
   if(ctx[db].sys||db==='default')E(1044,'42000',"Access denied: system database");const n=Object.keys(ctx[db].t).length;
   if(!my&&n&&!casc)E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. InvalidOperationException(message:Database ${db} is not empty. One or more tables exist.)`);
   delete ctx[db];if(my&&S.mydb===db)S.mydb=null;if(!my&&S.hvdb===db)S.hvdb='default';return my?okMy(n):okHv()}
  if(isK('CREATE')){p++;const ext=opt('EXTERNAL');K('TABLE');let ine=false;if(isK('IF')){p++;K('NOT');K('EXISTS');ine=true}
   const name=ident();const{db,tn}=dbOf(name);const D=needDb(db);
   const coldefs=()=>{Pn('(');const cols=[];for(;;){if(isK('PRIMARY')){p++;K('KEY');Pn('(');const k=ident();Pn(')');const c=cols.find(c=>c.n===k);if(c)c.pk=1}else{const n=ident();const tyT=pk();if(!tyT||tyT.k!=='i')syn();p++;let ty=tyT.v.toLowerCase();if(isP('(')){p++;val();if(isP(',')){p++;val()}Pn(')')}if(isP('<')){let d=1;p++;while(pk()&&d){if(isP('<'))d++;if(isP('>'))d--;p++}}const c={n,ty};
      while(pk()&&!isP(',')&&!isP(')')){if(isK('PRIMARY')){p++;K('KEY');c.pk=1}else if(isK('NOT')){p++;K('NULL')}else if(isK('NULL')||isK('AUTO_INCREMENT')||isK('UNSIGNED'))p++;else if(isK('DEFAULT')){p++;val()}else if(isK('COMMENT')){p++;val()}else syn()}cols.push(c)}
     if(isP(',')){p++;continue}Pn(')');break}return cols};
   const cols=coldefs();const T={cols,rows:[],ext};
   while(pk()){
    if(isK('ROW')){p++;K('FORMAT');K('DELIMITED');while(isK('FIELDS')||isK('LINES')||isK('COLLECTION')||isK('MAP')){const what=pk().v.toUpperCase();p++;if(what==='COLLECTION'){K('ITEMS')}if(what==='MAP'){K('KEYS')}K('TERMINATED');K('BY');const v=val();if(what==='FIELDS')T.delim=String(v).replace('\\t','\t')}}
    else if(!my&&isK('PARTITIONED')){p++;K('BY');const pc=coldefs();for(const c of pc){if(cols.some(x=>x.n.toLowerCase()===c.n.toLowerCase()))E(0,0,'FAILED: SemanticException [Error 10035]: Column repeated in partitioning columns')}T.part=pc.map(c=>c.n);T.cols=cols.concat(pc)}
    else if(!my&&isK('CLUSTERED')){p++;K('BY');Pn('(');const by=ident();while(isP(',')){p++;ident()}Pn(')');let sort=null;if(isK('SORTED')){p++;K('BY');Pn('(');const c=ident();let d=false;if(opt('DESC'))d=true;else opt('ASC');while(isP(',')){p++;ident();opt('ASC');opt('DESC')}Pn(')');sort={c,d}}K('INTO');const n=val();K('BUCKETS');T.buckets={by,n,sort}}
    else if(isK('STORED')){p++;if(opt('AS'))ident();else{K('BY');T.handler=val()}}
    else if(isK('WITH')){p++;K('SERDEPROPERTIES');T.serde=kv()}
    else if(isK('TBLPROPERTIES')){p++;T.tblp=kv();const sk=+(T.tblp['skip.header.line.count']||0);if(sk)T.skip=sk}
    else if(isK('LOCATION')){p++;T.loc=val()}
    else if(isK('COMMENT')){p++;val()}
    else if(isK('ENGINE')||isK('DEFAULT')||isK('CHARSET')){p++;if(isP('='))p++;if(pk())p++}
    else syn()}
   function kv(){const o={};Pn('(');for(;;){const k=val();Pn('=');o[k]=val();if(isP(',')){p++;continue}Pn(')');break}return o}
   if(T.buckets&&!T.cols.some(c=>c.n.toLowerCase()===T.buckets.by.toLowerCase()))E(0,0,`FAILED: SemanticException [Error 10002]: Invalid column reference '${T.buckets.by}' in CLUSTERED BY`);
   if(D.t[tn]){if(ine)return my?okMy(0,'\n1 warning'):okHv();my?E(1050,'42S01',`Table '${tn}' already exists`):E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. AlreadyExistsException(message:Table ${tn} already exists)`)}
   if(!my&&T.handler){if(!/HBaseStorageHandler/.test(T.handler))E(0,0,'FAILED: SemanticException Cannot find class '+T.handler);
    const map=String((T.serde||{})['hbase.columns.mapping']||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(!map.length)E(0,0,'FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. MetaException(message:org.apache.hadoop.hive.serde2.SerDeException Error: hbase.columns.mapping missing for this HBase table.)');
    if(map.length!==cols.length)E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. MetaException(message:org.apache.hadoop.hive.serde2.SerDeException: org.apache.hadoop.hive.hbase.HBaseSerDe: columns has ${cols.length} elements while hbase.columns.mapping has ${map.length} elements (counting the key if implicit))`);
    if(map.filter(m=>m===':key').length!==1)E(0,0,'FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. MetaException(message:org.apache.hadoop.hive.serde2.SerDeException: hbase.columns.mapping must contain exactly one :key)');
    const ht=(T.tblp||{})['hbase.table.name']||tn;const fams=[...new Set(map.filter(m=>m!==':key').map(m=>m.split(':')[0]))];
    if(!svcUp('hbase-master')||!svcUp('zookeeper-server'))E(0,0,'FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. MetaException(message:MasterNotRunningException: Can\'t get master address from ZooKeeper; znode data == null)');
    const has=!!HB.tables()[ht];
    if(!ext&&has)E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. MetaException(message:Table ${ht} already exists within HBase; use CREATE EXTERNAL TABLE instead to register it in Hive.)`);
    if(ext&&!has)E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. MetaException(message:HBase table ${ht} doesn't exist while the table is declared as an external table.)`);
    if(!has)HB.run(`create '${ht}',`+fams.map(f=>`'${f}'`).join(','),true);
    T.hbase={table:ht,map}}
   if(!my&&T.loc){const lp2=hp(T.loc);mkdirs(lp2)}
   D.t[tn]=T;return my?okMy(0):okHv()}
  if(isK('ALTER')){p++;K('TABLE');const nm=ident();const{db,tn,T}=getT(nm);
   if(isK('ADD')&&isK('COLUMNS',1)){p+=2;Pn('(');const add=[];for(;;){const n=ident();const ty=ident().toLowerCase();if(isK('COMMENT')){p++;val()}add.push({n,ty});if(isP(',')){p++;continue}Pn(')');break}if(pk())syn();
    for(const c of add)if(T.cols.some(x=>x.n.toLowerCase()===c.n.toLowerCase()))E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. Duplicate column name: ${c.n}`);
    const k=nData(T);T.cols.splice(k,0,...add);T.rows=T.rows.map(r=>r.slice(0,k).concat(add.map(()=>null),r.slice(k)));return my?okMy(0):okHv()}
   if(isK('RENAME')){p++;K('TO');const nn=ident();if(pk())syn();const{db:d2,tn:t2}=dbOf(nn);if(ctx[d2]&&ctx[d2].t[t2])E(0,0,`FAILED: Execution Error, return code 1 from org.apache.hadoop.hive.ql.exec.DDLTask. Unable to alter table. Table ${t2} already exists`);needDb(d2).t[t2]=T;delete ctx[db].t[tn];return my?okMy(0):okHv()}
   if(isK('ADD')&&isK('PARTITION',1)){p+=2;Pn('(');const k=ident();Pn('=');const v=val();Pn(')');return okHv()}
   if(isK('DROP')&&isK('PARTITION',1)){p+=2;Pn('(');const k=ident();Pn('=');const v=val();Pn(')');if(!T.part)E(0,0,'FAILED: SemanticException table is not partitioned');const i=T.cols.findIndex(c=>c.n.toLowerCase()===k.toLowerCase());T.rows=T.rows.filter(r=>String(r[i])!==String(v));return`Dropped the partition ${k}=${v}\n`+okHv()}
   syn()}
  if(isK('DROP')){p++;K('TABLE');let ie=false;if(isK('IF')){p++;K('EXISTS');ie=true}const name=ident();const{db,tn}=dbOf(name);const D=ctx[db];
   if(!D||!D.t[tn]){if(ie)return my?okMy(0):okHv();getT(name)}const T=D.t[tn];
   if(!my&&T.hbase&&!T.ext&&HB.tables()[T.hbase.table]){HB.run(`disable '${T.hbase.table}'`,true);HB.run(`drop '${T.hbase.table}'`,true)}
   delete D.t[tn];return my?okMy(0):okHv()}
  if(isK('DESCRIBE')||isK('DESC')){p++;
   if(!my&&(isK('DATABASE')||isK('SCHEMA'))){p++;opt('EXTENDED');const db=lc(ident());needDb(db);return`OK\n${db}\t\thdfs://quickstart.cloudera:8020${db==='default'?WH:WH+'/'+db+'.db'}\tcloudera\tUSER\t\nTime taken: ${tsec()} seconds, Fetched: 1 row(s)`}
   const fm=opt('FORMATTED')||opt('EXTENDED');const{T}=getT(ident());
   if(my)return myTab(['Field','Type','Null','Key','Default','Extra'],T.cols.map(c=>[c.n,c.ty,c.pk?'NO':'YES',c.pk?'PRI':'',null,'']))+`\n${T.cols.length} rows in set (0.00 sec)`;
   let o=T.cols.map(c=>c.n.padEnd(24)+'\t'+c.ty.padEnd(12)+'\t'+(T.hbase?'from deserializer':'')).join('\n');
   if(T.part)o+='\n\t \t \n# Partition Information\t \t \n# col_name            \tdata_type           \tcomment\n\t \t \n'+T.part.map(n=>n.padEnd(24)+'\t'+T.cols.find(c=>c.n===n).ty.padEnd(12)+'\t').join('\n');
   if(fm)o+=`\n\n# Detailed Table Information\nTable Type:          \t${T.ext?'EXTERNAL_TABLE':'MANAGED_TABLE'}\n`+(T.buckets?`Num Buckets:         \t${T.buckets.n}\nBucket Columns:      \t[${T.buckets.by}]\n`:'');
   return'OK\n'+o+`\nTime taken: ${tsec()} seconds, Fetched: ${T.cols.length+(T.part?T.part.length+4:0)} row(s)`}
  if(isK('TRUNCATE')){p++;opt('TABLE');const{T}=getT(ident());if(T.hbase||T.ext)E(0,0,'FAILED: SemanticException [Error 10146]: Cannot truncate non-managed table');T.rows=[];return my?okMy(0):okHv()}
  if(isK('INSERT')){p++;let ow=false;if(opt('OVERWRITE'))ow=true;else K('INTO');opt('TABLE');const tnm=ident();const{db,tn,T}=getT(tnm);let cl=null;let pspec=null;
   if(!my&&isK('PARTITION')){p++;Pn('(');pspec=[];for(;;){const k=ident();let v;if(isP('=')){p++;v=val()}pspec.push({k,v});if(isP(',')){p++;continue}Pn(')');break}}
   if(isP('(')){p++;cl=[];for(;;){cl.push(ident());if(isP(',')){p++;continue}Pn(')');break}}
   if(!my&&T.part&&!pspec)E(0,0,`FAILED: SemanticException [Error 10044]: Line 1:${text.indexOf(tnm)} Cannot insert into target table because column number/types are different '${tn}': Need to specify partition columns because the destination table is partitioned`);
   let rows;
   if(isK('SELECT')){if(my)syn();const q=selectQ();rows=q.out.map(r=>r.map(unw))}
   else{K('VALUES');const add=[];for(;;){Pn('(');const r=[];for(;;){r.push(val());if(isP(',')){p++;continue}Pn(')');break}add.push(r);if(isP(',')){p++;continue}break}rows=add}
   const k=nData(T);const dyn=pspec?pspec.filter(x=>x.v===undefined):[];
   if(dyn.length&&(S.hset||{})['hive.exec.dynamic.partition.mode']!=='nonstrict'&&!pspec.some(x=>x.v!==undefined))E(0,0,'FAILED: SemanticException [Error 10096]: Dynamic partition strict mode requires at least one static partition column. To turn this off set hive.exec.dynamic.partition.mode=nonstrict');
   if(dyn.length&&(S.hset||{})['hive.exec.dynamic.partition']==='false')E(0,0,'FAILED: SemanticException [Error 10095]: Dynamic partition is disabled. Either enable it by setting hive.exec.dynamic.partition=true or specify partition column values');
   const want_n=T.part?k+dyn.length:T.cols.length;
   const outRows=rows.map(r=>{const o=T.cols.map(()=>null);if(cl){if(cl.length!==r.length)E(1136,'21S01','Column count doesn\'t match value count at row 1');cl.forEach((n,i)=>{const j=T.cols.findIndex(c=>c.n.toLowerCase()===n.toLowerCase());if(j<0)E(1054,'42S22',`Unknown column '${n}' in 'field list'`);o[j]=coerce(r[i],T.cols[j].ty)});return o}
     if(r.length!==want_n)my?E(1136,'21S01','Column count doesn\'t match value count at row 1'):E(0,0,`FAILED: SemanticException [Error 10044]: Line 1:${Math.max(0,text.indexOf(tnm))} Cannot insert into target table because column number/types are different '${tn}': Table insclause-0 has ${want_n} columns, but query has ${r.length} columns.`);
     for(let i=0;i<k;i++)o[i]=coerce(r[i],T.cols[i].ty);
     if(T.part){let d=k;pspec.forEach((ps,i)=>{const j=T.cols.findIndex(c=>c.n.toLowerCase()===ps.k.toLowerCase());if(j<0)E(0,0,`FAILED: SemanticException [Error 10006]: Line 1:0 Partition not found ${ps.k}`);o[j]=coerce(ps.v!==undefined?ps.v:r[d++],T.cols[j].ty)})}else for(let i=k;i<T.cols.length;i++)o[i]=coerce(r[i],T.cols[i].ty);
     return o});
   if(my){const kk=T.cols.findIndex(c=>c.pk);if(kk>=0)for(const r of outRows){if(T.rows.some(x=>x[kk]===r[kk])||outRows.filter(x=>x[kk]===r[kk]).length>1)E(1062,'23000',`Duplicate entry '${r[kk]}' for key 'PRIMARY'`)}}
   if(T.hbase){for(const r of outRows){const rk=r[T.hbase.map.indexOf(':key')];T.hbase.map.forEach((m,i)=>{if(m!==':key'&&r[i]!=null)HB.run(`put '${T.hbase.table}','${rk}','${m}','${r[i]}'`,true)})}}
   else{if(ow){if(T.part&&pspec){const touched=new Set(outRows.map(r=>JSON.stringify(r.slice(k))));const stat=pspec.every(x=>x.v!==undefined);T.rows=T.rows.filter(r=>!touched.has(JSON.stringify(r.slice(k)))&&!(stat&&JSON.stringify(r.slice(k))===JSON.stringify(pspec.map(x=>coerce(x.v,'string')))))}else T.rows=[]}T.rows.push(...outRows);if(T.buckets)T.bfilled=(S.hset||{})['hive.enforce.bucketing']==='true'||!!T.bfilled}
   if(my)return okMy(outRows.length,outRows.length>1?`\nRecords: ${outRows.length}  Duplicates: 0  Warnings: 0`:'');
   const pinfo=T.part?[...new Set(outRows.map(r=>T.part.map((n,i)=>n+'='+enc(r[k+i])).join('/')))].map(x=>`\tLoading partition {${x.replace('=','=')}}\n`).join(''):'';
   return MR(T.buckets?2:1)+`Loading data to table ${db}.${tn}`+(T.part?` partition (${T.part.join(', ')}=null)\n${pinfo}`:'\n')+`Table ${db}.${tn} stats: [numFiles=${T.buckets&&T.bfilled?T.buckets.n:1}, numRows=${outRows.length}, totalSize=${outRows.length*24}]\n`+okHv()}
  if(isK('LOAD')){if(my)syn();p++;K('DATA');const local=opt('LOCAL');K('INPATH');const src=val();const ow=opt('OVERWRITE');K('INTO');K('TABLE');const tnm=ident();const{db,tn,T}=getT(tnm);
   let pspec=null;if(isK('PARTITION')){p++;Pn('(');pspec=[];for(;;){const k=ident();Pn('=');pspec.push({k,v:val()});if(isP(',')){p++;continue}Pn(')');break}}if(pk())syn();
   if(T.part&&!pspec)E(0,0,'FAILED: SemanticException [Error 10062]: Need to specify partition columns because the destination table is partitioned');
   if(!T.part&&pspec)E(0,0,`FAILED: SemanticException [Error 10035]: Line 1:${text.length-10} Table is not partitioned but partition spec exists: {${pspec.map(x=>x.k+'='+x.v).join(', ')}}`);
   let content;if(local){const f=S.fs[lp(src)];if(!f||f.d)E(0,0,`FAILED: SemanticException Line 1:23 Invalid path ''${src}'': No files matching path file:${lp(src)}`);content=f.c}
   else{const h=hp(src);const fl=hdfsFilesUnder(h);if(!fl||!fl.length)E(0,0,`FAILED: SemanticException Line 1:17 Invalid path ''${src}'': No files matching path hdfs://quickstart.cloudera:8020${h}`);content=fl.join('');for(const k of Object.keys(S.hdfs))if(k===h||k.startsWith(h+'/'))if(!S.hdfs[k].d)delete S.hdfs[k]}
   const dl=T.delim??'\u0001';const k=nData(T);let lines=content.split('\n').filter(l=>l.length);if(T.skip)lines=lines.slice(T.skip);
   const pv=T.part?T.part.map(n=>{const ps=pspec.find(x=>x.k.toLowerCase()===n.toLowerCase());if(!ps)E(0,0,`FAILED: SemanticException [Error 10006]: Line 1:0 Partition not found ${n}`);return ps.v}):[];
   const rows=lines.map(l=>{const f=l.replace(/\r$/,'').split(dl);const r=[];for(let i=0;i<k;i++){const c=T.cols[i];r.push(f[i]===undefined||f[i]==='\\N'?null:coerce(f[i],c.ty))}pv.forEach((v,i)=>r.push(coerce(v,T.cols[k+i].ty)));return r});
   if(ow){if(T.part){const key=JSON.stringify(pv.map((v,i)=>coerce(v,T.cols[k+i].ty)));T.rows=T.rows.filter(r=>JSON.stringify(r.slice(k))!==key)}else T.rows=[]}T.rows.push(...rows);
   return`Loading data to table ${db}.${tn}`+(T.part?` partition (${T.part.map((n,i)=>n+'='+pv[i]).join(', ')})`:'')+`\n${T.part?'Partition':'Table'} ${db}.${tn}${T.part?'{'+T.part.map((n,i)=>n+'='+pv[i]).join(', ')+'}':''} stats: [numFiles=1, ${T.part?'numRows=0, ':''}totalSize=${content.length}${T.part?', rawDataSize=0':''}]\n`+okHv()}
  if(isK('UPDATE')){if(!my)E(0,0,'FAILED: SemanticException [Error 10294]: Attempt to do update or delete using transaction manager that does not support these operations.');p++;const{T}=getT(ident());K('SET');const sets=[];for(;;){const c=ident();Pn('=');sets.push([c,val()]);if(isP(',')){p++;continue}break}let w=null;if(opt('WHERE'))w=orC();
   let n=0;const cols=T.cols;for(const r of T.rows)if(!w||tst(w,{row:r,cols})){sets.forEach(([c,v])=>{const j=T.cols.findIndex(x=>x.n.toLowerCase()===c.toLowerCase());if(j<0)E(1054,'42S22',`Unknown column '${c}' in 'field list'`);r[j]=coerce(v,T.cols[j].ty)});n++}
   return okMy(n,`\nRows matched: ${n}  Changed: ${n}  Warnings: 0`)}
  if(isK('DELETE')){if(!my)E(0,0,'FAILED: SemanticException [Error 10294]: Attempt to do update or delete using transaction manager that does not support these operations.');p++;K('FROM');const{T}=getT(ident());let w=null;if(opt('WHERE'))w=orC();const b=T.rows.length;T.rows=T.rows.filter(r=>w&&!tst(w,{row:r,cols:T.cols}));return okMy(b-T.rows.length)}
  if(isK('SELECT')){const q=selectQ();if(want==='rows')return q;
   if(my)return q.out.length?myTab(q.head,q.out.map(r=>r.map(fmtMy)))+`\n${q.out.length} row${q.out.length>1?'s':''} in set (0.00 sec)`:'Empty set (0.00 sec)';
   const body=q.out.map(r=>r.map(fmt).join('\t')).join('\n');
   return(q.mr?MR(q.stages):'')+'OK\n'+(body?body+'\n':'')+`Time taken: ${tsec()} seconds, Fetched: ${q.out.length} row(s)`}
  syn()}
 function myTab(h,rows){const w=h.map((x,i)=>Math.max(String(x).length,...rows.map(r=>String(r[i]??'NULL').length)));const line='+'+w.map(n=>'-'.repeat(n+2)).join('+')+'+';
  const fmt=r=>'|'+r.map((v,i)=>{const s=String(v??'NULL');return' '+(typeof v==='number'?s.padStart(w[i]):s.padEnd(w[i]))+' '}).join('|')+'|';return[line,fmt(h),line,...rows.map(fmt),line].join('\n')}
 function runSQL(dialect,stmt){try{return{out:SQL(dialect,stmt)}}catch(e){
  if(e&&e.err)return{out:e.err,err:1};
  if(e&&e.near!=null){const n=String(e.near).slice(0,40);return{out:dialect==='mysql'?`ERROR 1064 (42000): You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${n}' at line 1`:`NoViableAltException(-1@[])\nFAILED: ParseException line 1:${Math.max(0,stmt.length-n.length)} cannot recognize input near '${n.split(/\s+/).slice(0,3).join("' '")}'`,err:1}}
  return{out:'Internal error: '+e,err:1}}}
 function splitStmts(s){const out=[];let cur='',q=null;for(const ch of s){if(q){cur+=ch;if(ch===q)q=null;continue}if(ch==="'"||ch==='"'||ch==='`'){q=ch;cur+=ch;continue}if(ch===';'){if(cur.trim())out.push(cur.trim());cur='';continue}cur+=ch}return{done:out,rest:cur}}

 /* ================= Sqoop ================= */
 function sqoop(a){
  const tool=a[0];const o={},extra=[];const alias={'-m':'--num-mappers','--m':'--num-mappers'};
  const flags=new Set(['--hive-import','--direct','--hive-overwrite','--create-hive-table','--verbose','--append','-P']);
  for(let i=1;i<a.length;i++){let k=a[i];if(/^-{1,2}[\w-]/.test(k)){k=alias[k]||k;if(flags.has(k)){o[k]=true;continue}const v=a[i+1];if(v===undefined)return{out:`Error parsing arguments for ${tool}: Missing argument for option: ${k}`,err:1};o[k]=v;i++}else extra.push(k)}
  const valid={'list-databases':['--connect','--username','--password','-P'],'list-tables':['--connect','--username','--password','-P'],
   'import':['--connect','--username','--password','--table','--num-mappers','--target-dir','--warehouse-dir','--where','--columns','--hive-import','--hive-table','--hive-overwrite','--create-hive-table','--fields-terminated-by','--split-by','--direct','--append','--delete-target-dir','--verbose','-P'],
   'import-all-tables':['--connect','--username','--password','--num-mappers','--warehouse-dir','--hive-import','--verbose','-P'],
   'export':['--connect','--username','--password','--table','--num-mappers','--export-dir','--input-fields-terminated-by','--update-key','--update-mode','--columns','--verbose','-P']};
  const head=S.env.ACCUMULO_HOME?'':'Warning: /usr/lib/sqoop/../accumulo does not exist! Accumulo imports will fail.\nPlease set $ACCUMULO_HOME to the root of your Accumulo installation.\n';
  const L=x=>`${new Date().toISOString().slice(2,10).replace(/-/g,'/')} ${new Date().toTimeString().slice(0,8)} INFO ${x}`;
  if(tool==='help'||tool===undefined)return{out:'usage: sqoop COMMAND [ARGS]\n\nAvailable commands:\n  export             Export an HDFS directory to a database table\n  help               List available commands\n  import             Import a table from a database to HDFS\n  import-all-tables  Import tables from a database to HDFS\n  list-databases     List available databases on a server\n  list-tables        List available tables in a database\n  version            Display version information'};
  if(tool==='version')return{out:head+'Sqoop 1.4.6-cdh5.13.0'};
  if(!valid[tool])return{out:`No such sqoop tool: ${tool}. See 'sqoop help'.`,err:1};
  const bad=Object.keys(o).find(k=>!valid[tool].includes(k));if(bad)return{out:head+`ERROR tool.BaseSqoopTool: Error parsing arguments for ${tool}:\nERROR tool.BaseSqoopTool: Unrecognized argument: ${bad}`+(extra.length?'\nERROR tool.BaseSqoopTool: Unrecognized argument: '+extra.join(' '):'')+`\n\nTry --help for usage instructions.`,err:1};
  if(extra.length)return{out:head+`ERROR tool.BaseSqoopTool: Error parsing arguments for ${tool}:\nERROR tool.BaseSqoopTool: Unrecognized argument: ${extra[0]}\n\nTry --help for usage instructions.`,err:1};
  if(!o['--connect'])return{out:head+'ERROR tool.BaseSqoopTool: Error parsing arguments: --connect is required',err:1};
  const m=/^jdbc:mysql:\/\/(localhost|127\.0\.0\.1|quickstart\.cloudera|quickstart)(:3306)?(\/(\w*))?$/.exec(o['--connect']);
  if(!m)return{out:head+`ERROR sqoop.Sqoop: Got exception running Sqoop: java.lang.RuntimeException: Could not load db driver class / bad connect string: ${o['--connect']}`,err:1};
  if(!svcUp('mysqld'))return{out:head+'ERROR manager.SqlManager: Error executing statement: com.mysql.jdbc.exceptions.jdbc4.CommunicationsException: Communications link failure',err:1};
  if(o['--username']!=='root'||(o['--password']!=='cloudera'&&!o['-P']))return{out:head+`ERROR manager.SqlManager: Error executing statement: java.sql.SQLException: Access denied for user '${o['--username']||''}'@'localhost' (using password: ${o['--password']?'YES':'NO'})`,err:1};
  const dbn=m[4];
  const start=L('sqoop.Sqoop: Running Sqoop version: 1.4.6-cdh5.13.0')+'\n'+L('manager.MySQLManager: Preparing to use a MySQL streaming resultset.')+'\n';
  if(tool==='list-databases')return{out:head+start+Object.keys(S.my).sort().join('\n')};
  const D=S.my[dbn];if(!dbn)return{out:head+start+'ERROR manager.SqlManager: Error reading database metadata: java.sql.SQLException: No database selected',err:1};
  if(!D)return{out:head+start+`ERROR manager.SqlManager: Error executing statement: com.mysql.jdbc.exceptions.jdbc4.MySQLSyntaxErrorException: Unknown database '${dbn}'`,err:1};
  if(tool==='list-tables')return{out:head+start+Object.keys(D.t).sort().join('\n')};
  const nm=+(o['--num-mappers']||4);if(!(nm>0))return{out:head+'ERROR: --num-mappers must be a positive number',err:1};
  const job=(kind,n,tn='')=>L('tool.CodeGenTool: Beginning code generation')+'\n'+L(`mapreduce.${kind}JobBase: Beginning ${kind.toLowerCase()} of ${tn}`)+'\n'+L('mapreduce.Job: Running job: job_1766300000000_00'+(10+Math.floor(Math.random()*80)))+'\n'+L('mapreduce.Job:  map 0% reduce 0%')+'\n'+L('mapreduce.Job:  map 100% reduce 0%')+'\n'+L('mapreduce.Job: Job job_1766300000000_0042 completed successfully')+'\n'+L(`mapreduce.${kind}JobBase: ${kind==='Import'?'Retrieved':'Exported'} ${n} records.`);
  if(!svcUp('hadoop-hdfs-namenode'))return{out:head+'ERROR tool.ImportTool: java.net.ConnectException: Call From quickstart.cloudera to quickstart.cloudera:8020 failed on connection exception',err:1};
  if(S.safe&&tool!=='export')return{out:head+start+'ERROR tool.ImportTool: Encountered IOException running import job: org.apache.hadoop.hdfs.server.namenode.SafeModeException: Cannot create directory. Name node is in safe mode.',err:1};
  function importOne(tn,T,target){let rows=T.rows;let cols=T.cols;
   if(o['--where']){try{rows=SQL('mysql','SELECT * FROM '+dbn+'.'+tn+' WHERE '+o['--where'],'rows')}catch(e){return{err:1,out:`ERROR manager.SqlManager: Error executing statement: com.mysql.jdbc.exceptions.jdbc4.MySQLSyntaxErrorException: You have an error in your SQL syntax near '${o['--where']}'`}}}
   let idx=cols.map((c,i)=>i);if(o['--columns']){const want=o['--columns'].split(',').map(s=>s.trim().toLowerCase());idx=want.map(w=>cols.findIndex(c=>c.n.toLowerCase()===w));if(idx.some(i=>i<0))return{err:1,out:'ERROR tool.ImportTool: Imported Failed: column not found: '+o['--columns']};cols=idx.map(i=>T.cols[i])}
   const data=rows.map(r=>idx.map(i=>r[i]));
   if(o['--hive-import']){let ht=o['--hive-table']||tn;let hdb='default';if(ht.includes('.'))[hdb,ht]=ht.split('.');if(!S.hv[hdb])return{err:1,out:`ERROR tool.ImportTool: Import failed: java.io.IOException: Hive exited with status 88\nFAILED: SemanticException [Error 10072]: Database does not exist: ${hdb}`};
    let H=S.hv[hdb].t[ht];if(!H)H=S.hv[hdb].t[ht]={cols:cols.map(c=>({n:c.n,ty:NUMT.test(c.ty)?(/int/.test(c.ty)?'int':'double'):'string'})),rows:[],delim:'\u0001'};
    if(H.cols.length!==cols.length)return{err:1,out:'ERROR tool.ImportTool: Import failed: Hive table '+hdb+'.'+ht+' has '+H.cols.length+' columns but the import has '+cols.length};
    if(o['--hive-overwrite'])H.rows=[];H.rows.push(...data.map(r=>r.map((v,i)=>coerce(v,H.cols[i].ty))));
    return{out:job('Import',data.length,tn)+'\n'+L('hive.HiveImport: Loading uploaded data into Hive')+'\nOK\nTime taken: '+tsec()+' seconds\nLoading data to table '+hdb+'.'+ht+'\nTable '+hdb+'.'+ht+' stats: [numFiles='+(nm)+', totalSize='+data.length*12+']\nOK\nTime taken: '+tsec(.3,.9)+' seconds\n'+L('hive.HiveImport: Hive import complete.')}}
   const dir=hp(target);if(exists(dir)){if(o['--delete-target-dir']){for(const k of Object.keys(S.hdfs))if(k===dir||k.startsWith(dir+'/'))delete S.hdfs[k]}else if(!o['--append'])return{err:1,out:`ERROR tool.ImportTool: Import failed: org.apache.hadoop.mapred.FileAlreadyExistsException: Output directory hdfs://quickstart.cloudera:8020${dir} already exists`}}
   mkdirs(dir);const dl=o['--fields-terminated-by']||',';const parts=Math.min(nm,Math.max(1,data.length));
   for(let i=0;i<parts;i++){const slice=data.filter((_,j)=>j%parts===i);S.hdfs[dir+'/part-m-0000'+i]={c:slice.map(r=>r.map(v=>v==null?'null':v).join(dl)).join('\n')+(slice.length?'\n':''),t:NOW()}}
   S.hdfs[dir+'/_SUCCESS']={c:'',t:NOW()};return{out:job('Import',data.length,tn)}}
  if(tool==='import'){if(!o['--table'])return{out:head+'ERROR tool.BaseSqoopTool: Error parsing arguments for import:\nMust specify destination with --table or --query',err:1};
   const T=D.t[o['--table']];if(!T)return{out:head+start+`ERROR manager.SqlManager: Error executing statement: com.mysql.jdbc.exceptions.jdbc4.MySQLSyntaxErrorException: Table '${dbn}.${o['--table']}' doesn't exist`,err:1};
   if(nm>1&&!T.cols.some(c=>c.pk)&&!o['--split-by'])return{out:head+start+`ERROR tool.ImportTool: Import failed: No primary key could be found for table ${o['--table']}. Please specify one with --split-by or perform a sequential import with '-m 1'.`,err:1};
   const r=importOne(o['--table'],T,o['--target-dir']||(o['--warehouse-dir']?o['--warehouse-dir']+'/'+o['--table']:HHOME+'/'+o['--table']));return{out:head+start+r.out,err:r.err}}
  if(tool==='import-all-tables'){let out=head+start;for(const tn of Object.keys(D.t).sort()){const T=D.t[tn];const r=importOne(tn,T,(o['--warehouse-dir']||HHOME)+'/'+tn);out+=r.out+'\n';if(r.err)return{out,err:1}}return{out}}
  if(tool==='export'){if(!o['--table'])return{out:head+'ERROR tool.BaseSqoopTool: Error parsing arguments for export:\nExport requires a --table or a --call argument.',err:1};
   if(!o['--export-dir'])return{out:head+'ERROR tool.BaseSqoopTool: Error parsing arguments for export:\nExport requires an --export-dir argument or --hcatalog-table argument.',err:1};
   const T=D.t[o['--table']];if(!T)return{out:head+start+`ERROR manager.SqlManager: Error executing statement: com.mysql.jdbc.exceptions.jdbc4.MySQLSyntaxErrorException: Table '${dbn}.${o['--table']}' doesn't exist`,err:1};
   const um=o['--update-mode'];if(um&&!['updateonly','allowinsert'].includes(um))return{out:head+`ERROR tool.BaseSqoopTool: Error parsing arguments for export:\nERROR tool.BaseSqoopTool: Unrecognized argument: ${um}`,err:1};
   const dir=hp(o['--export-dir']);const files=hdfsFilesUnder(dir);if(!files)return{out:head+start+`ERROR tool.ExportTool: Encountered IOException running export job: org.apache.hadoop.mapreduce.lib.input.InvalidInputException: Input path does not exist: hdfs://quickstart.cloudera:8020${dir}`,err:1};
   const dl=(o['--input-fields-terminated-by']||',').replace('\\t','\t').replace("\\001",'\u0001');
   const lines=files.join('').split('\n').filter(l=>l.length);let cols=T.cols;if(o['--columns']){const w=o['--columns'].split(',').map(s=>s.trim().toLowerCase());cols=w.map(x=>T.cols.find(c=>c.n.toLowerCase()===x)).filter(Boolean)}
   const parsed=[];for(const l of lines){const f=l.split(dl);if(f.length!==cols.length||cols.some((c,i)=>NUMT.test(c.ty)&&f[i]!=='\\N'&&f[i]!=='null'&&isNaN(Number(f[i]))))return{out:head+start+L('mapreduce.Job:  map 0% reduce 0%')+'\n'+L('mapreduce.Job: Task Id : attempt_1766300000000_0042_m_000000_0, Status : FAILED')+`\nError: java.io.IOException: Can't export data, please check failed map task logs\nCaused by: java.lang.RuntimeException: Can't parse input data: '${l.replace(/\u0001/g,'^A')}'\n`+'ERROR tool.ExportTool: Error during export: Export job failed!'+(dl===','&&l.includes('\u0001')?'\n(hint: this Hive table uses the default ^A separator, not a comma)':''),err:1};
    parsed.push(f.map(x=>x==='\\N'||x==='null'?null:x))}
   const k=o['--update-key'];let ins=0,upd=0;
   if(k){const ki=T.cols.findIndex(c=>c.n.toLowerCase()===k.toLowerCase());if(ki<0)return{out:head+start+`ERROR tool.ExportTool: Error during export: Unknown column '${k}' in 'where clause'`,err:1};const kc=cols.findIndex(c=>c.n.toLowerCase()===k.toLowerCase());
    for(const f of parsed){const kv=coerce(f[kc],T.cols[ki].ty);const ex=T.rows.find(r=>r[ki]===kv);if(ex){cols.forEach((c,i)=>{ex[T.cols.indexOf(c)]=coerce(f[i],c.ty)});upd++}else if(um==='allowinsert'){const r=T.cols.map(()=>null);cols.forEach((c,i)=>r[T.cols.indexOf(c)]=coerce(f[i],c.ty));T.rows.push(r);ins++}}}
   else{const pki=T.cols.findIndex(c=>c.pk);for(const f of parsed){const r=T.cols.map(()=>null);cols.forEach((c,i)=>r[T.cols.indexOf(c)]=coerce(f[i],c.ty));if(pki>=0&&T.rows.some(x=>x[pki]===r[pki]))return{out:head+start+`ERROR tool.ExportTool: Error during export: Export job failed!\nCaused by: com.mysql.jdbc.exceptions.jdbc4.MySQLIntegrityConstraintViolationException: Duplicate entry '${r[pki]}' for key 'PRIMARY'`,err:1};T.rows.push(r);ins++}}
   return{out:head+start+job('Export',ins+upd,o['--table'])+(k?`\n(${upd} updated, ${ins} inserted)`:'')}}
 }
 function mkdirs(p){const parts=p.split('/').filter(Boolean);let cur='';for(const x of parts){cur+='/'+x;if(!S.hdfs[cur])S.hdfs[cur]={d:1,t:NOW()}}}

 /* ================= HDFS commands ================= */
 function hdfsCmd(a,deprec){let out=deprec?'DEPRECATED: Use of this script to execute hdfs command is deprecated.\nInstead use the hdfs command for it.\n\n':'';
  if(!svcUp('hadoop-hdfs-namenode'))return{out:out+'ls: Call From quickstart.cloudera/127.0.0.1 to quickstart.cloudera:8020 failed on connection exception: java.net.ConnectException: Connection refused',err:1};
  const op=a[0];const args=a.slice(1).filter(x=>!/^-(p|r|R|f|skipTrash)$/.test(x));const has=f=>a.includes(f);
  const safeErr=what=>({out:out+`${what}: Cannot create directory. Name node is in safe mode.`,err:1});
  const fmt=(p,v)=>v.d?`drwxr-xr-x   - cloudera cloudera          0 ${v.t||NOW()} ${p}`:`-rw-r--r--   1 cloudera cloudera ${String((v.c||'').length).padStart(10)} ${v.t||NOW()} ${p}`;
  switch(op){
   case '-ls':{const p=hp(args[0]||'');if(!exists(p))return{out:out+`ls: \`${args[0]||'.'}': No such file or directory`,err:1};
    if(!hdfsIsDir(p))return{out:out+fmt(p,{c:hdfsRead(p)})};const k=[...hdfsList(p)].sort((x,y)=>x[0]<y[0]?-1:1);return{out:out+(k.length?`Found ${k.length} items\n`+k.map(([n,v])=>fmt((p==='/'?'':p)+'/'+n,v)).join('\n'):'')}}
   case '-mkdir':{if(!args.length)return{out:out+'-mkdir: Not enough arguments: expected 1 but got 0',err:1};if(S.safe)return safeErr('mkdir');for(const x of args){const p=hp(x);if(exists(p))return{out:out+`mkdir: \`${x}': File exists`,err:1};if(!has('-p')&&!exists(parent(p)))return{out:out+`mkdir: \`${x}': No such file or directory`,err:1};mkdirs(p)}return{out:out.trim()}}
   case '-put':case '-copyFromLocal':case '-moveFromLocal':{if(args.length<2)return{out:out+`${op}: Not enough arguments: expected 1 but got 0`,err:1};if(S.safe)return safeErr('put');const dst=hp(args[args.length-1]);
    for(const s of args.slice(0,-1)){const f=S.fs[lp(s)];if(!f||f.d)return{out:out+`put: \`${s}': No such file or directory`,err:1};const target=hdfsIsDir(dst)?dst+'/'+base(lp(s)):dst;if(!hdfsIsDir(dst)&&!exists(parent(target)))return{out:out+`put: \`${args[args.length-1]}': No such file or directory`,err:1};if(S.hdfs[target])return{out:out+`put: \`${target.replace(HHOME+'/','')}': File exists`,err:1};S.hdfs[target]={c:f.c,t:NOW()};if(op==='-moveFromLocal')delete S.fs[lp(s)]}return{out:out.trim()}}
   case '-get':case '-copyToLocal':{const src=hp(args[0]||'');const c=hdfsRead(src);if(c==null)return{out:out+`get: \`${args[0]}': No such file or directory`,err:1};S.fs[lp(args[1]||base(src))]={c};return{out:out.trim()}}
   case '-cat':case '-text':{if(!args.length)return{out:out+'-cat: Not enough arguments',err:1};let r='';for(const x of args){const p=hp(x);if(x.endsWith('*')){const d=hp(x.slice(0,-1).replace(/\/$/,''));const f=hdfsFilesUnder(d);if(!f)return{out:out+`cat: \`${x}': No such file or directory`,err:1};r+=f.join('');continue}if(hdfsIsDir(p))return{out:out+`cat: \`${x}': Is a directory`,err:1};const c=hdfsRead(p);if(c==null)return{out:out+`cat: \`${x}': No such file or directory`,err:1};r+=c}return{out:out+r.replace(/\u0001/g,'^A').replace(/\n$/,'')}}
   case '-rm':case '-rmr':{if(S.safe)return safeErr('rm');for(const x of args){const p=hp(x);const h=hiveAt(p);if(h)return{out:out+`rm: \`${x}': this folder belongs to Hive table ${h.db}.${h.t} (drop the table in Hive instead)`,err:1};if(!S.hdfs[p])return{out:out+`rm: \`${x}': No such file or directory`,err:1};if(S.hdfs[p].d&&!(has('-r')||has('-R')||op==='-rmr'))return{out:out+`rm: \`${x}': Is a directory`,err:1};for(const k of Object.keys(S.hdfs))if(k===p||k.startsWith(p+'/'))delete S.hdfs[k];out+=`Deleted ${x}\n`}return{out:out.trim()}}
   case '-tail':{const p=hp(args[0]||'');const c2=hdfsRead(p);if(c2==null)return{out:out+`tail: \`${args[0]}': No such file or directory`,err:1};return{out:out+c2.slice(-1024).replace(/\n$/,'')}}
   case '-cp':case '-mv':{if(args.length<2)return{out:out+`${op}: Not enough arguments`,err:1};if(S.safe)return safeErr(op.slice(1));const dst=hp(args[args.length-1]);
    for(const x of args.slice(0,-1)){const src=hp(x);if(!exists(src))return{out:out+`${op.slice(1)}: \`${x}': No such file or directory`,err:1};const target=hdfsIsDir(dst)?dst+'/'+base(src):dst;if(S.hdfs[target]&&!S.hdfs[target].d)return{out:out+`${op.slice(1)}: \`${target.replace(HHOME+'/','')}': File exists`,err:1};
     if(hdfsIsDir(src)){for(const k of Object.keys(S.hdfs))if(k===src||k.startsWith(src+'/')){S.hdfs[target+k.slice(src.length)]={...S.hdfs[k]};if(op==='-mv')delete S.hdfs[k]}}else{S.hdfs[target]={c:hdfsRead(src),t:NOW()};if(op==='-mv')delete S.hdfs[src]}}return{out:out.trim()}}
   case '-du':{const p=hp(args[0]||'');if(!exists(p))return{out:out+`du: \`${args[0]}': No such file or directory`,err:1};const k=hdfsIsDir(p)?[...hdfsList(p)]:[[base(p),{c:hdfsRead(p)}]];return{out:out+k.map(([n,v])=>`${String(v.d?0:(v.c||'').length).padEnd(10)}  ${(hdfsIsDir(p)?(p==='/'?'':p)+'/'+n:p)}`).join('\n')}}
   case '-touchz':{const p=hp(args[0]);S.hdfs[p]={c:'',t:NOW()};return{out:out.trim()}}
   default:return{out:out+(op?op+': Unknown command':'Usage: hadoop fs [generic options]\n\t[-cat <src> ...]\n\t[-get <src> <localdst>]\n\t[-ls [<path> ...]]\n\t[-mkdir [-p] <path> ...]\n\t[-put <localsrc> ... <dst>]\n\t[-rm [-r] <src> ...]'),err:!!op}}}

 /* ================= Python MapReduce programs + pipes ================= */
 function pyRun(script,args,stdin){const f=S.fs[lp(script)];if(!f||f.d)return{out:`python: can't open file '${script}': [Errno 2] No such file or directory`,err:1};const src=f.c;
  let input=stdin;if(/fileinput/.test(src)&&args.length){const parts=[];for(const a of args){const g=S.fs[lp(a)];if(!g||g.d)return{out:`Traceback (most recent call last):\n  File "${script}", line 3, in <module>\n    for line in fileinput.input():\nIOError: [Errno 2] No such file or directory: '${a}'`,err:1};parts.push(g.c)}input=parts.join('')}
  input=input||'';const lines=input.split('\n').filter((l,i,a)=>!(i===a.length-1&&l===''));const out=[];
  if(/storecost/.test(src)){const m=new Map();for(let l of lines){l=l.trim();const f=l.split('\t');if(f.length!==2){return{out:out.join('\n')+(out.length?'\n':'')+`Traceback (most recent call last):\n  File "${script}", line 5, in <module>\n    location, cost = line.split('\\t')\nValueError: ${f.length>2?'too many values to unpack':'need more than 1 value to unpack'}`,err:1}}const c=Number(f[1]);if(isNaN(c))continue;m.set(f[0],(m.get(f[0])||0)+c)}
   for(const[k,v]of m)out.push(k+'\t'+v.toFixed(6));return{out:out.join('\n')}}
  if(/len\(data\)\s*==\s*6/.test(src)){for(const l of lines){const d=l.trim().split('\t');if(d.length===6)out.push(d[2]+'\t'+d[4])}return{out:out.join('\n')}}
  if(/mywordcount/.test(src)){const m=new Map();for(let l of lines){l=l.trim();const i=l.indexOf('\t');if(i<0){return{out:`Traceback (most recent call last):\n  File "${script}", line 6, in <module>\n    word,count = line.split('\\t',1)\nValueError: need more than 1 value to unpack`,err:1}}const w=l.slice(0,i),c=parseInt(l.slice(i+1));if(isNaN(c))continue;m.set(w,(m.get(w)||0)+c)}
   for(const[k,v]of m)out.push(`('${k}', ${v})`);return{out:out.join('\n')}}
  if(/\.split\(\)/.test(src)&&/["']1["']/.test(src)){for(const l of lines)for(const w of l.trim().split(/\s+/).filter(Boolean))out.push(w+'\t1');return{out:out.join('\n')}}
  if(/print/.test(src)&&!/stdin|fileinput/.test(src)){const m=[...src.matchAll(/print\s*\(?\s*["'](.*?)["']/g)].map(x=>x[1]);return{out:m.join('\n')}}
  return{out:'(this simulator runs the MapReduce programs from the lab sheets: mapword.py, wordred.py, mapstore.py, redstore.py)',err:1}}
 function splitPipe(line){const out=[];let cur='',q=null;for(const ch of line){if(q){cur+=ch;if(ch===q)q=null;continue}if(ch==="'"||ch==='"'){q=ch;cur+=ch;continue}if(ch==='|'){out.push(cur.trim());cur='';continue}cur+=ch}out.push(cur.trim());return out}
 function pipeline(line,ui){const st=splitPipe(line);let data=null;
  for(let i=0;i<st.length;i++){const a=argv(expand(st[i]));const c=a[0];let r;
   if(!c)return{out:'bash: syntax error near unexpected token `|\'',err:1};
   if(c==='python'||c==='python2'||c==='python3'){if(!a[1])return{out:'Python 2.6.6 (r266:84292, Jul 23 2015, 15:22:56)\n(interactive Python is not simulated; run a script: python mapword.py)',err:1};r=pyRun(a[1],a.slice(2),data)}
   else if(c==='sort'){const ls=(data||'').split('\n').filter(x=>x.length);const rev=a.includes('-r');const nm=a.includes('-n');ls.sort((x,y)=>nm?parseFloat(x)-parseFloat(y):x.localeCompare(y,'en',{sensitivity:'base'})||(x<y?-1:x>y?1:0));if(rev)ls.reverse();r={out:ls.join('\n')}}
   else if(c==='head'||c==='tail'){let n=10;const k=a.indexOf('-n');if(k>0)n=+a[k+1];else{const m=a.find(x=>/^-\d+$/.test(x));if(m)n=+m.slice(1)}const ls=(data??'').split('\n').filter(x=>x.length);r={out:(c==='head'?ls.slice(0,n):ls.slice(-n)).join('\n')}}
   else if(c==='wc'){const s=data??'';const ls=s.split('\n').filter(x=>x.length);r={out:a.includes('-l')?String(ls.length):`${ls.length} ${s.split(/\s+/).filter(Boolean).length} ${s.length}`}}
   else if(c==='uniq'){const ls=(data??'').split('\n').filter(x=>x.length);r={out:ls.filter((x,j)=>x!==ls[j-1]).join('\n')}}
   else if(c==='grep'){const pat=a[1]||'';const ls=(data??'').split('\n').filter(x=>x.length);r={out:ls.filter(x=>x.includes(pat)).join('\n')}}
   else if(i===0){r=linux(st[i],ui,true)}
   else return{out:`bash: ${c}: command not supported after a pipe in this simulator`,err:1};
   if(r.err)return r;data=(r.out||'')+((r.out||'')?'\n':'')}
  return{out:(data||'').replace(/\n$/,'')}}
 /* ================= Pig (Grunt shell) ================= */
 const PIGLOG=x=>`${NOW()}:${String(new Date().getSeconds()).padStart(2,'0')},${String(Math.floor(Math.random()*999)).padStart(3,'0')} [main] INFO  ${x}`;
 function pigStart(local){sess.pig={rels:{},local:!!local};return{mode:'pig',out:[PIGLOG('org.apache.pig.Main - Apache Pig version 0.12.0-cdh5.13.0 (rexported) compiled Oct 04 2017, 11:09:03'),PIGLOG('org.apache.pig.Main - Logging error messages to: /home/cloudera/pig_'+Date.now()+'.log'),local?PIGLOG('org.apache.pig.backend.hadoop.executionengine.HExecutionEngine - Connecting to hadoop file system at: file:///'):PIGLOG('org.apache.pig.backend.hadoop.executionengine.HExecutionEngine - Connecting to hadoop file system at: hdfs://quickstart.cloudera:8020'),local?'':PIGLOG('org.apache.pig.backend.hadoop.executionengine.HExecutionEngine - Connecting to map-reduce job tracker at: localhost:8021')].filter(Boolean).join('\n')}}
 function pigLex(s){const t=[];let i=0;while(i<s.length){const c=s[i];if(/\s/.test(c)){i++;continue}
   if(c==='-'&&s[i+1]==='-'){while(i<s.length&&s[i]!=='\n')i++;continue}
   if(c==="'"){let j=i+1,o='';while(j<s.length&&s[j]!=="'"){if(s[j]==='\\'&&j+1<s.length){o+=s[j]+s[j+1];j+=2;continue}o+=s[j++]}if(j>=s.length)throw{at:i,msg:'Unexpected end of quoted string'};t.push({k:'s',v:o,at:i});i=j+1;continue}
   let m=/^\$\d+/.exec(s.slice(i));if(m){t.push({k:'i',v:m[0],at:i});i+=m[0].length;continue}
   m=/^\d+(\.\d+)?[LlFf]?/.exec(s.slice(i));if(m){t.push({k:'n',v:parseFloat(m[0]),dbl:m[0].includes('.'),at:i});i+=m[0].length;continue}
   m=/^[A-Za-z_][\w]*(::[A-Za-z_]\w*)?/.exec(s.slice(i));if(m){t.push({k:'i',v:m[0],at:i});i+=m[0].length;continue}
   m=/^(==|!=|<=|>=|<|>|=|\(|\)|,|\*|\.|-|\+|\/|%|\{|\}|:|#|\[|\]|;|\?)/.exec(s.slice(i));if(m){t.push({k:'p',v:m[0],at:i});i+=m[0].length;continue}
   throw{at:i,msg:`Unexpected character '${c}'`}}return t}
 const PT={int:1,long:1,float:1,double:1,chararray:1,bytearray:1,boolean:1};
 const pnum=v=>{if(v==null||v==='')return null;if(typeof v==='number')return v;const n=Number(String(v).trim());return isNaN(n)?null:n};
 function pcast(v,ty){if(v==null)return null;if(ty==='int'||ty==='long'){const n=pnum(v);return n==null?null:Math.trunc(n)}if(ty==='float'||ty==='double'){const n=pnum(v);return n==null?null:{d:n}}if(ty==='chararray')return String(v&&v.d!=null?v.d:v);return v}
 const pv=v=>v&&typeof v==='object'&&v.d!=null?v.d:v;
 function pfmt(v){if(v==null)return'';if(v&&v.bag)return'{'+v.bag.map(pfmt).join(',')+'}';if(Array.isArray(v))return'('+v.map(pfmt).join(',')+')';if(v&&v.d!=null){const n=v.d;return Number.isInteger(n)?n.toFixed(1):String(n)}return String(v)}
 function pstore(v,dl){if(v==null)return'';if(v&&v.bag)return'{'+v.bag.map(t=>'('+t.map(x=>pstore(x,',')).join(',')+')').join(',')+'}';if(Array.isArray(v))return'('+v.map(x=>pstore(x,',')).join(',')+')';return pfmt(v)}
 function pigExec(stmt){const rels=sess.pig.rels;const src=stmt;let t;try{t=pigLex(stmt)}catch(e){return{out:`ERROR 1200: <line 1, column ${e.at}>  ${e.msg}`,err:1}}
  let p=0;const pk=(o=0)=>t[p+o];const isK=(w,o=0)=>pk(o)&&pk(o).k==='i'&&pk(o).v.toUpperCase()===w;const isP=(v,o=0)=>pk(o)&&pk(o).k==='p'&&pk(o).v===v;
  const syn=()=>{const x=pk();throw{pig:`ERROR 1200: <line 1, column ${x?x.at:src.length}>  Syntax error, unexpected symbol at or near '${x?(x.k==='s'?"'"+x.v+"'":x.v):'<EOF>'}'`}};
  const K=w=>{if(!isK(w))syn();p++};const Pn=v=>{if(!isP(v))syn();p++};const opt=w=>isK(w)?(p++,true):false;
  const ident=()=>{const x=pk();if(!x||x.k!=='i')syn();p++;return x.v};
  const PE=msg=>{throw{pig:msg}};
  const getRel=n=>{if(!rels[n])PE(`ERROR 1000: Error during parsing. Undefined alias: ${n}`);if(rels[n].err)PE(rels[n].err);return rels[n]};
  const schStr=sch=>sch?'{'+sch.map(f=>f.inner?`${f.n}: {(${f.inner.map(g=>g.n+': '+(g.t||'bytearray')).join(',')})}`:`${f.n?f.n+': ':''}${f.t||'bytearray'}`).join(',')+'}':null;
  function fieldIdx(R,name){if(/^\$\d+$/.test(name)){const i=+name.slice(1);if(R.schema&&i>=R.schema.length)PE(`ERROR 1025: Out of bound access. Trying to access non-existent column: ${i}. Schema ${schStr(R.schema)} has ${R.schema.length} column(s).`);return i}
   if(!R.schema)PE(`ERROR 1025: Invalid field projection. Projected field [${name}] does not exist.`);
   let i=R.schema.findIndex(f=>f.n===name);if(i<0){const hits=R.schema.map((f,j)=>f.n&&f.n.split('::').pop()===name?j:-1).filter(j=>j>=0);if(hits.length===1)i=hits[0];else if(hits.length>1)PE(`ERROR 1025: Found more than one match: ${hits.map(j=>R.schema[j].n).join(', ')}`)}
   if(i<0)PE(`ERROR 1025: <line 1, column ${src.indexOf(name)}> Invalid field projection. Projected field [${name}] does not exist in schema: ${(R.schema||[]).map(f=>f.n+':'+(f.inner?'bag{tuple('+f.inner.map(g=>g.n+':'+(g.t||'bytearray')).join(',')+')}':f.t||'bytearray')).join(',')}.`);return i}
  /* expressions: returns {f(row), name, type} */
  function prim(R){const x=pk();if(!x)syn();
   if(isP('(')&&pk(1)&&pk(1).k==='i'&&PT[pk(1).v.toLowerCase()]&&isP(')',2)){const ty=pk(1).v.toLowerCase();p+=3;const e=prim(R);return{f:r=>pcast(pv(e.f(r)),ty),name:e.name,t:ty}}
   if(isP('(')){p++;const e=expr(R);Pn(')');return e}
   if(isP('-')){p++;const e=prim(R);return{f:r=>{const v=pnum(pv(e.f(r)));return v==null?null:-v},t:e.t}}
   if(x.k==='s'){p++;return{f:()=>x.v,t:'chararray'}}
   if(x.k==='n'){p++;return{f:()=>x.dbl?{d:x.v}:x.v,t:x.dbl?'double':'int'}}
   if(x.k==='i'&&isP('(',1)){const fn=x.v.toUpperCase();p+=2;const args=[];if(!isP(')')){for(;;){args.push(expr(R));if(isP(',')){p++;continue}break}}Pn(')');
    const vals=r=>{const a=args[0]?args[0].f(r):null;return a&&a.bag?a.bag.map(tu=>pv(tu[0])):[]};
    const nums=r=>vals(r).map(pnum).filter(v=>v!=null);
    switch(fn){case'COUNT':return{f:r=>vals(r).filter(v=>v!=null).length,t:'long'};case'COUNT_STAR':return{f:r=>{const a=args[0].f(r);return a&&a.bag?a.bag.length:0},t:'long'};
     case'SUM':return{f:r=>{const n=nums(r);if(!n.length)return null;const s=n.reduce((a,b)=>a+b,0);return args[0].it==='int'||args[0].it==='long'?s:{d:s}},t:'double'};
     case'AVG':return{f:r=>{const n=nums(r);return n.length?{d:n.reduce((a,b)=>a+b,0)/n.length}:null},t:'double'};
     case'MAX':case'MIN':return{f:r=>{const v=vals(r).filter(x=>x!=null);if(!v.length)return null;const typed=args[0].it&&args[0].it!=='bytearray'&&args[0].it!=='chararray';if(typed||v.every(x=>typeof x==='number')){const n=v.map(pnum).filter(x=>x!=null);if(!n.length)return null;const m=fn==='MAX'?Math.max(...n):Math.min(...n);return args[0].it==='int'||args[0].it==='long'?m:{d:m}}const n=v.map(pnum);if(n.some(x=>x==null)){return v.map(String).sort()[fn==='MAX'?v.length-1:0]}return{d:fn==='MAX'?Math.max(...n):Math.min(...n)}},t:'double'};
     case'SIZE':return{f:r=>{const a=args[0].f(r);return a&&a.bag?a.bag.length:a==null?null:String(pv(a)).length},t:'long'};
     case'CONCAT':return{f:r=>{const v=args.map(a=>pv(a.f(r)));return v.some(x=>x==null)?null:v.join('')},t:'chararray'};
     case'UPPER':return{f:r=>{const v=pv(args[0].f(r));return v==null?null:String(v).toUpperCase()},t:'chararray'};case'LOWER':return{f:r=>{const v=pv(args[0].f(r));return v==null?null:String(v).toLowerCase()},t:'chararray'};
     case'ROUND':return{f:r=>{const v=pnum(pv(args[0].f(r)));return v==null?null:Math.round(v)},t:'long'}}
    PE(`ERROR 1070: Could not resolve ${x.v} using imports: [, java.lang., org.apache.pig.builtin., org.apache.pig.impl.builtin.]`)}
   if(x.k==='i'){p++;const name=x.v;
    if(isP('.')){p++;const sub=ident();const bi=fieldIdx(R,name);const bf=R.schema&&R.schema[bi];if(!bf||!bf.inner)PE(`ERROR 1128: Cannot find field ${sub} in ${name}`);const si=bf.inner.findIndex(f=>f.n===sub||(f.n&&f.n.split('::').pop()===sub));if(si<0)PE(`ERROR 1128: Cannot find field ${sub} in ${name}:bag{:tuple(${bf.inner.map(f=>f.n+':'+(f.t||'bytearray')).join(',')})}`);
     return{f:r=>{const b=r[bi];return b&&b.bag?{bag:b.bag.map(tu=>[tu[si]])}:null},name:sub,it:bf.inner[si].t||'bytearray',t:'bag'}}
    const i=fieldIdx(R,name);const f=R.schema&&R.schema[i];return{f:r=>r[i],name:f?f.n:null,t:f?(f.inner?'bag':f.t||'bytearray'):'bytearray',inner:f&&f.inner,it:f&&f.t}}
   syn()}
  function term(R){let a=prim(R);while(isP('*')||isP('/')||isP('%')){const op=pk().v;p++;const b=prim(R);const A=a,B=b;const dbl=[A.t,B.t].some(t=>t==='double'||t==='float'||t==='bytearray');a={f:r=>{const x=pnum(pv(A.f(r))),y=pnum(pv(B.f(r)));if(x==null||y==null)return null;const v=op==='*'?x*y:op==='/'?(y===0?null:(dbl?x/y:Math.trunc(x/y))):x%y;return v==null?null:dbl?{d:v}:v},t:dbl?'double':'int'}}return a}
  function expr(R){let a=term(R);while(isP('+')||isP('-')){const op=pk().v;p++;const b=term(R);const A=a,B=b;const dbl=[A.t,B.t].some(t=>t==='double'||t==='float'||t==='bytearray');a={f:r=>{const x=pnum(pv(A.f(r))),y=pnum(pv(B.f(r)));if(x==null||y==null)return null;const v=op==='+'?x+y:x-y;return dbl?{d:v}:v},t:dbl?'double':'int'}}return a}
  function cmpv(a,b,ta,tb){a=pv(a);b=pv(b);if(a==null||b==null)return null;const numeric=[ta,tb].some(t=>t&&t!=='bytearray'&&t!=='chararray')||(typeof a==='number'||typeof b==='number');
   if(numeric&&ta!=='chararray'&&tb!=='chararray'){const x=pnum(a),y=pnum(b);if(x==null||y==null)return null;return x<y?-1:x>y?1:0}const x=String(a),y=String(b);return x<y?-1:x>y?1:0}
  function cond(R){let a=andc(R);while(isK('OR')){p++;const A=a,B=andc(R);a=r=>A(r)||B(r)}return a}
  function andc(R){let a=notc(R);while(isK('AND')){p++;const A=a,B=notc(R);a=r=>A(r)&&B(r)}return a}
  function notc(R){if(isK('NOT')){p++;const c=notc(R);return r=>!c(r)}
   if(isP('(')){const save=p;p++;try{const c=cond(R);if(isP(')')){p++;return c}}catch(e){if(!e||!e.pig)throw e}p=save}
   const l=expr(R);if(isK('IS')){p++;const neg=opt('NOT');K('NULL');return r=>{const v=pv(l.f(r));return neg?v!=null:v==null}}
   if(isK('MATCHES')){p++;const x=pk();if(!x||x.k!=='s')syn();p++;const re=new RegExp('^'+x.v+'$');return r=>{const v=pv(l.f(r));return v!=null&&re.test(String(v))}}
   const o=pk();if(!o||o.k!=='p'||!['==','!=','<','>','<=','>='].includes(o.v)){if(o&&o.k==='p'&&o.v==='=')PE(`ERROR 1200: <line 1, column ${o.at}>  Syntax error, unexpected symbol at or near '='  (use == to compare)`);syn()}p++;const rr=expr(R);
   return r=>{const c=cmpv(l.f(r),rr.f(r),l.t,rr.t);if(c==null)return false;return{'==':c===0,'!=':c!==0,'<':c<0,'>':c>0,'<=':c<=0,'>=':c>=0}[o.v]}}
  /* relation expressions */
  function relExpr(){if(isP('(')){p++;const R=opExpr();Pn(')');return R}const n=ident();return getRel(n)}
  function readPath(path){const local=sess.pig.local;const full=local?lp(path):hp(path);let files;if(local){const f=S.fs[full];if(f&&!f.d)files=[f.c];else{const kids=Object.keys(S.fs).filter(k=>parent(k)===full&&!S.fs[k].d);files=kids.length?kids.map(k=>S.fs[k].c):null}}else files=hdfsFilesUnder(full);
   if(!files)return{err:`ERROR 2118: Input path does not exist: ${local?'file:'+full:'hdfs://quickstart.cloudera:8020'+full}`};return{text:files.join('')}}
  function opExpr(){
   if(isK('LOAD')){p++;const x=pk();if(!x||x.k!=='s')syn();p++;let dl='\t';if(opt('USING')){const fn=ident();Pn('(');if(pk()&&pk().k==='s'){dl=pk().v.replace('\\t','\t').replace('\\u0001','\u0001');p++}Pn(')');if(!/^(PigStorage|TextLoader)$/i.test(fn)&&!/Storage$/.test(fn))PE(`ERROR 1070: Could not resolve ${fn} using imports`);if(/TextLoader/i.test(fn))dl=null}
    let schema=null;if(opt('AS')){schema=[];Pn('(');for(;;){const n=ident();let ty=null;if(isP(':')){p++;ty=ident().toLowerCase();if(!PT[ty])syn()}schema.push({n,t:ty||'bytearray'});if(isP(',')){p++;continue}Pn(')');break}}
    const rd=readPath(x.v);if(rd.err)return{schema,rows:[],err:rd.err,lazy:1,src:x.v};
    let conv=0;const rows=rd.text.split('\n').filter(l=>l.length).map(l=>{l=l.replace(/\r$/,'');const f=dl==null?[l]:l.split(dl);if(!schema)return f;return schema.map((s,i)=>{const v=f[i];if(v===undefined||v==='')return null;if(s.t==='bytearray'||s.t==='chararray')return v;const c=pcast(v,s.t);if(c==null)conv++;return c})});
    return{schema,rows,conv,src:x.v,mr:'m'}}
   if(isK('FOREACH')){p++;const R=relExpr();K('GENERATE');const gens=[];for(;;){if(isK('FLATTEN')){p++;Pn('(');const e=expr(R);Pn(')');gens.push({e,flat:1})}else{const e=expr(R);let as=null;if(opt('AS'))as=ident();gens.push({e,as})}if(isP(',')){p++;continue}break}
    const schema=gens.map(g=>({n:g.as||(g.e.name&&!g.e.name.startsWith('$')?g.e.name:null),t:g.e.t==='bag'?null:g.e.t,inner:g.e.t==='bag'?(g.e.inner||[{n:g.e.name,t:g.e.it}]):null})).map(f=>f.inner?f:{n:f.n,t:f.t||'bytearray'});
    const rows=R.rows.map(r=>gens.map(g=>g.e.f(r)));return{schema,rows,mr:R.mr}}
   if(isK('FILTER')){p++;const R=relExpr();K('BY');const c=cond(R);return{schema:R.schema,rows:R.rows.filter(r=>c(r)),mr:R.mr}}
   if(isK('GROUP')||isK('COGROUP')){const cg=pk().v.toUpperCase()==='COGROUP';p++;const ins=[];for(;;){const nm=isP('(')?null:pk()&&pk().v;const R=relExpr();let key;if(opt('ALL'))key={all:1};else{K('BY');if(isP('(')){p++;const ks=[];for(;;){ks.push(expr(R));if(isP(',')){p++;continue}Pn(')');break}key={ks}}else key={ks:[expr(R)]}}ins.push({R,key,nm:nm||'null'});if(isK('PARALLEL')){p+=2}if(isP(',')){p++;continue}break}
    const kOf=(i,r)=>{const k=ins[i].key;if(k.all)return'all';if(k.ks.length===1)return pv(k.ks[0].f(r));return k.ks.map(e=>pv(e.f(r)))};
    const groups=new Map();ins.forEach((x,i)=>x.R.rows.forEach(r=>{const kv=kOf(i,r);const ks=JSON.stringify(kv);if(!groups.has(ks))groups.set(ks,{k:kv,b:ins.map(()=>[])});groups.get(ks).b[i].push(r)}));
    const keys=[...groups.keys()].sort((a,b)=>{const x=groups.get(a).k,y=groups.get(b).k;if(x==null)return-1;if(y==null)return 1;const xs=Array.isArray(x)?x.map(v=>v==null?'':String(v)).join('\u0000'):x,ys=Array.isArray(y)?y.map(v=>v==null?'':String(v)).join('\u0000'):y;if(typeof xs==='number'&&typeof ys==='number')return xs-ys;return String(xs)<String(ys)?-1:String(xs)>String(ys)?1:0});
    const kt=ins[0].key.all?'chararray':ins[0].key.ks.length===1?(ins[0].key.ks[0].t||'bytearray'):null;
    const schema=[kt?{n:'group',t:kt}:{n:'group',t:'tuple',tup:ins[0].key.ks.map(e=>({n:e.name,t:e.t}))}].concat(ins.map(x=>({n:x.nm,inner:x.R.schema||[]})));
    const rows=keys.map(k=>{const g=groups.get(k);return[Array.isArray(g.k)?g.k:g.k,...g.b.map(b=>({bag:b.slice().reverse()}))]});return{schema,rows,mr:'r'}}
   if(isK('JOIN')){p++;const ins=[];let kind='inner';for(;;){const nm=pk().v;const R=relExpr();K('BY');let ks;if(isP('(')){p++;ks=[];for(;;){ks.push(expr(R));if(isP(',')){p++;continue}Pn(')');break}}else ks=[expr(R)];
     if(isK('LEFT')||isK('RIGHT')||isK('FULL')){kind=pk().v.toLowerCase();p++;opt('OUTER')}ins.push({R,ks,nm});if(isP(',')){p++;continue}break}
    if(ins.length<2)syn();const[A,B]=ins;const key=(x,r)=>JSON.stringify(x.ks.map(e=>{const v=pv(e.f(r));return v==null?null:String(v)}));
    const out=[];const usedB=new Set();const sortK=[];
    A.R.rows.forEach(a=>{const ka=key(A,a);let hit=false;if(!JSON.parse(ka).includes(null))B.R.rows.forEach((b,j)=>{if(key(B,b)===ka){out.push({k:ka,r:a.concat(b)});hit=true;usedB.add(j)}});if(!hit&&(kind==='left'||kind==='full'))out.push({k:ka,r:a.concat((B.R.schema||B.R.rows[0]||[]).map(()=>null))})});
    if(kind==='right'||kind==='full')B.R.rows.forEach((b,j)=>{if(!usedB.has(j))out.push({k:key(B,b),r:(A.R.schema||A.R.rows[0]||[]).map(()=>null).concat(b)})});
    out.sort((x,y)=>x.k<y.k?-1:x.k>y.k?1:0);
    const sch=(x)=>(x.R.schema||[]).map(f=>({...f,n:x.nm+'::'+f.n}));return{schema:A.R.schema&&B.R.schema?sch(A).concat(sch(B)):null,rows:out.map(o=>o.r),mr:'r'}}
   if(isK('CROSS')){p++;const ins=[];for(;;){const nm=pk().v;ins.push({R:relExpr(),nm});if(isP(',')){p++;continue}break}let rows=[[]];for(const x of ins){const nr=[];for(const r of rows)for(const s of x.R.rows)nr.push(r.concat(s));rows=nr}
    return{schema:ins.every(x=>x.R.schema)?ins.flatMap(x=>x.R.schema.map(f=>({...f,n:x.nm+'::'+f.n}))):null,rows,mr:'r'}}
   if(isK('UNION')){p++;const ins=[];for(;;){ins.push(relExpr());if(isP(',')){p++;continue}break}const s0=ins[0].schema;const same=ins.every(x=>JSON.stringify(x.schema)===JSON.stringify(s0));return{schema:same?s0:null,rows:ins.flatMap(x=>x.rows),mr:'m'}}
   if(isK('DISTINCT')){p++;const R=relExpr();const seen=new Set();const rows=R.rows.filter(r=>{const k=JSON.stringify(r);if(seen.has(k))return false;seen.add(k);return true}).sort((a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:1);return{schema:R.schema,rows,mr:'r'}}
   if(isK('LIMIT')){p++;const R=relExpr();const n=pk();if(!n||n.k!=='n')syn();p++;return{schema:R.schema,rows:R.rows.slice(0,n.v),mr:R.mr||'m'}}
   if(isK('ORDER')){p++;const R=relExpr();K('BY');const ks=[];for(;;){const e=expr(R);let d=false;if(opt('DESC'))d=true;else opt('ASC');ks.push({e,d});if(isP(',')){p++;continue}break}
    const rows=R.rows.slice().sort((a,b)=>{for(const{e,d}of ks){const x=pv(e.f(a)),y=pv(e.f(b));if(x===y)continue;if(x==null)return d?1:-1;if(y==null)return d?-1:1;const num=e.t&&e.t!=='bytearray'&&e.t!=='chararray';const r=num?pnum(x)-pnum(y):(String(x)<String(y)?-1:1);if(r)return d?-r:r}return 0});return{schema:R.schema,rows,mr:'r'}}
   if(isK('SAMPLE')){p++;const R=relExpr();p++;return{schema:R.schema,rows:R.rows.filter((_,i)=>i%2===0),mr:'m'}}
   syn()}
  const logs=n=>[PIGLOG('org.apache.pig.tools.pigstats.ScriptState - Pig features used in the script: '+(n||'UNKNOWN')),PIGLOG('org.apache.pig.backend.hadoop.executionengine.mapReduceLayer.MapReduceLauncher - 100% complete'),PIGLOG('org.apache.pig.backend.hadoop.executionengine.mapReduceLayer.MapReduceLauncher - Success!'),PIGLOG('org.apache.hadoop.mapreduce.lib.input.FileInputFormat - Total input paths to process : 1')];
  try{
   if(!t.length)return{out:''};
   if(isK('DUMP')){p++;const n=ident();if(pk())syn();const R=getRel(n);return{out:logs(R.feat).join('\n')+'\n'+R.rows.map(pfmt).join('\n')}}
   if(isK('DESCRIBE')){p++;const n=ident();if(pk())syn();const R=getRel(n);return{out:R.schema?`${n}: ${schStr(R.schema)}`:`Schema for ${n} unknown.`}}
   if(isK('EXPLAIN')){p++;const n=ident();const R=getRel(n);const L=R.src?`hdfs://quickstart.cloudera:8020/user/cloudera/${R.src}`:n;return{out:`#-----------------------------------------------\n# New Logical Plan:\n#-----------------------------------------------\n${n}: (Name: LOStore Schema: ${R.schema?R.schema.map(f=>f.n+'#'+Math.floor(Math.random()*90+10)+':'+(f.t||'bag')).join(','):'unknown'})\n|\n|---${n}: (Name: LOLoad Schema: ...)RequiredFields:null\n#-----------------------------------------------\n# Physical Plan:\n#-----------------------------------------------\n${n}: Store(fakefile:org.apache.pig.builtin.PigStorage) - scope-${Math.floor(Math.random()*90+10)}\n|\n|---${n}: Load(${L}:PigStorage(',')) - scope-${Math.floor(Math.random()*90+10)}\n#--------------------------------------------------\n# Map Reduce Plan                                  \n#--------------------------------------------------\nMapReduce node scope-137\nMap Plan\n${n}: Store(fakefile:org.apache.pig.builtin.PigStorage) - scope-136\n|\n|---${n}: Load(${L}:PigStorage(',')) - scope-135--------\nGlobal sort: false\n----------------`}}
   if(isK('ILLUSTRATE')){p++;const n=ident();const R=getRel(n);const s=R.rows.find(r=>r.every(v=>v!=null))||R.rows[0]||[];const cols=(R.schema||s.map((_,i)=>({n:'$'+i}))).map(f=>`${n}.${f.n}:${f.inner?'bag':f.t||'bytearray'}`);const vals=(s||[]).map(pfmt);const w=cols.map((c,i)=>Math.max(c.length,(vals[i]||'').length));
    const line='-'.repeat(w.reduce((a,b)=>a+b+3,n.length+4));return{out:`${line}\n| ${n}${' '.repeat(2)}| ${cols.map((c,i)=>c.padEnd(w[i])).join(' | ')} | \n${line}\n| ${' '.repeat(n.length)}  | ${vals.map((v,i)=>v.padEnd(w[i])).join(' | ')} | \n${line}`}}
   if(isK('STORE')){p++;const n=ident();K('INTO');const x=pk();if(!x||x.k!=='s')syn();p++;let dl='\t';if(opt('USING')){ident();Pn('(');if(pk()&&pk().k==='s'){dl=pk().v.replace('\\t','\t');p++}Pn(')')}if(pk())syn();const R=getRel(n);
    const local=sess.pig.local;const full=local?lp(x.v):hp(x.v);const full2=(local?'file:':'hdfs://quickstart.cloudera:8020')+full;
    if(local?S.fs[full]:exists(full))return{out:`${PIGLOG('org.apache.pig.tools.pigstats.ScriptState - Pig features used in the script: UNKNOWN')}\nERROR org.apache.pig.tools.grunt.Grunt - ERROR 6000: \n<line 1, column 0> Output Location Validation Failed for: '${full2} More info to follow:\nOutput directory ${full2} already exists\nDetails at logfile: /home/cloudera/pig_${Date.now()}.log`,err:1};
    if(!local&&S.safe)return{out:'ERROR 6000: Output Location Validation Failed: Name node is in safe mode.',err:1};
    const txt=R.rows.map(r=>r.map(v=>pstore(v,dl)).join(dl)).join('\n')+(R.rows.length?'\n':'');const part=R.mr==='r'?'part-r-00000':'part-m-00000';
    if(local){S.fs[full]={d:1};S.fs[full+'/'+part]={c:txt};S.fs[full+'/_SUCCESS']={c:''}}else{mkdirs(full);S.hdfs[full+'/'+part]={c:txt,t:NOW()};S.hdfs[full+'/_SUCCESS']={c:'',t:NOW()}}
    return{out:logs(R.feat).slice(0,3).join('\n')+`\n\nInput(s):\nSuccessfully read ${R.rows.length} records from: "${R.src?(local?'file:'+lp(R.src):'hdfs://quickstart.cloudera:8020'+hp(R.src)):full2}"\n\nOutput(s):\nSuccessfully stored ${R.rows.length} records (${txt.length} bytes) in: "${full2}"`}}
   if(isK('SPLIT')){p++;const R=relExpr();K('INTO');const outs=[];for(;;){const n=ident();if(opt('OTHERWISE')){outs.push({n,other:1})}else{K('IF');outs.push({n,c:cond(R)})}if(isP(',')){p++;continue}break}if(pk())syn();
    for(const o of outs){rels[o.n]={schema:R.schema,rows:o.other?R.rows.filter(r=>!outs.some(x=>x.c&&x.c(r))):R.rows.filter(r=>o.c(r)),mr:'m',feat:'SPLIT'}}return{out:''}}
   if(pk().k==='i'&&isP('=',1)){const n=ident();p++;const feat=pk()&&pk().v.toUpperCase();const R=opExpr();if(isP(';'))p++;if(pk())syn();R.feat=feat==='GROUP'?'GROUP_BY':feat==='ORDER'?'ORDER_BY':feat==='JOIN'?'HASH_JOIN':feat;if(R.err){rels[n]={...R,err:R.err};return{out:''}}
    rels[n]=R;return{out:R.conv?PIGLOG(`org.apache.pig.backend.hadoop.executionengine.mapReduceLayer.MapReduceLauncher - Encountered Warning FIELD_DISCARDED_TYPE_CONVERSION_FAILED ${R.conv} time(s).`):''}}
   syn()}catch(e){if(e&&e.pig)return{out:/^ERROR 2118/.test(e.pig)?`${logs().slice(0,1)}\nERROR org.apache.pig.tools.grunt.Grunt - ${e.pig}\nDetails at logfile: /home/cloudera/pig_${Date.now()}.log`:`${PIGLOG('org.apache.pig.tools.grunt.Grunt - ').replace('INFO ','ERROR')}${e.pig}\nDetails at logfile: /home/cloudera/pig_${Date.now()}.log`,err:1};throw e}}
 function pig(line){const tr=line.trim();
  if(!sess.buf){if(/^(quit|exit)\s*;?$/i.test(tr))return{mode:'linux',out:''};if(/^clear\s*;?$/i.test(tr))return{clear:1};if(/^help\s*;?$/i.test(tr))return{out:'Commands:\n<pig latin statement>; - See the PigLatin manual for details: http://hadoop.apache.org/pig\nFile system commands:\n    fs <fs arguments> - Equivalent to Hadoop dfs command\nDiagnostic commands:\n    describe <alias>, explain <alias>, illustrate <alias>\nUtility commands:\n    dump <alias>; clear; help; quit;'};
   if(/^fs\s/i.test(tr)){const a=argv(tr.replace(/;$/,'')).slice(1);return hdfsCmd(a,false)}if(/^sh\s/i.test(tr))return linux(tr.replace(/^sh\s+/i,'').replace(/;$/,''),{edit:()=>{}});
   if(/^(dump|describe|explain|illustrate)\s+\w+\s*$/i.test(tr))return pigExec(tr)}
  sess.buf+=(sess.buf?'\n':'')+line;const{done,rest}=splitStmts(sess.buf);sess.buf=rest.trim()?rest:'';const outs=[];let err=0,mode=null;for(const st of done){if(/^(quit|exit)$/i.test(st.trim())){mode='linux';break}const r=pigExec(st);if(r.out)outs.push(r.out);if(r.err)err=1}
  return{out:outs.join('\n'),err,mode}}
 /* ================= Linux shell ================= */
 const HELP_SH='Commands on this lab machine:\n  hbase shell          open the HBase shell\n  hive                 open the Hive shell\n  mysql -u root -pcloudera   open MySQL\n  sqoop import|export|list-databases|list-tables|import-all-tables ...\n  hadoop fs / hdfs dfs -ls -mkdir -put -get -cat -rm\n  hadoop dfsadmin -safemode leave|enter|get\n  sudo service <name> start|stop|restart|status\n  ls  cat  echo  mkdir  rm  pwd  cd  gedit/nano <file>  export VAR=value  clear';
 function linux(line,ui,noPipe){
  line=line.trim();if(!line)return{out:''};
  if(!noPipe&&splitPipe(line).length>1&&!/^echo\b/.test(line))return pipeline(line,ui);
  let redir=null;const rm=/^(.*?)\s*(>>?)\s*(\S+)\s*$/.exec(line);if(rm&&/^echo\b/.test(rm[1])){redir={app:rm[2]==='>>',f:rm[3]};line=rm[1]}
  let a=argv(expand(line));if(a[0]==='sudo')a=a.slice(1);
  const asg=/^(\w+)=(.*)$/.exec(a[0]||'');if(asg&&a.length===1){S.env[asg[1]]=asg[2];return{out:''}}
  const c=a[0];
  switch(c){
   case 'help':return{out:HELP_SH};
   case 'clear':return{clear:1};
   case 'pwd':return{out:S.cwd};
   case 'whoami':return{out:'cloudera'};
   case 'hostname':return{out:'quickstart.cloudera'};
   case 'date':return{out:new Date().toString()};
   case 'export':{for(const x of a.slice(1)){const m=/^(\w+)=(.*)$/.exec(x);if(m)S.env[m[1]]=m[2];else if(!(x in S.env))S.env[x]=S.env[x]??''}return{out:''}}
   case 'env':case 'printenv':return{out:Object.entries(S.env).map(([k,v])=>k+'='+v).join('\n')||'HOME=/home/cloudera\nUSER=cloudera'};
   case 'echo':{const t=a.slice(1).join(' ');if(redir){const p=lp(redir.f);const old=redir.app&&S.fs[p]?S.fs[p].c:'';S.fs[p]={c:old+t+'\n'};return{out:''}}return{out:t}}
   case 'll':case 'ls':{const long=c==='ll'||a.some(x=>/^-\w*l/.test(x));const all=a.some(x=>/^-\w*a/.test(x));const p=lp(a.filter(x=>!x.startsWith('-'))[1]||'.');if(long){if(S.fs[p]&&!S.fs[p].d)return{out:`-rw-rw-r-- 1 cloudera cloudera ${String((S.fs[p].c||'').length).padStart(5)} ${NOW().slice(5)} ${base(p)}`};const k=Object.keys(S.fs).filter(k=>k!==p&&parent(k)===p).sort();const rows=(all?[['.',{d:1}],['..',{d:1}]]:[]).concat(k.map(x=>[base(x),S.fs[x]]));return{out:'total '+(rows.length*4)+'\n'+rows.map(([n,v])=>`${v.d?'drwxrwxr-x':'-rw-rw-r--'} ${v.d?2:1} cloudera cloudera ${String(v.d?4096:(v.c||'').length).padStart(5)} ${NOW().slice(5)} ${n}`).join('\n')}}if(S.fs[p]&&!S.fs[p].d)return{out:base(p)};if(!S.fs[p]&&p!==HOME&&!Object.keys(S.fs).some(k=>parent(k)===p))return{out:`ls: cannot access ${a[1]}: No such file or directory`,err:1};
    const k=Object.keys(S.fs).filter(k=>k!==p&&parent(k)===p).map(base).sort();return{out:k.join('  ')}}
   case 'cd':{const p=lp(a[1]||'~');if(p!==HOME&&!(S.fs[p]&&S.fs[p].d))return{out:`bash: cd: ${a[1]}: No such file or directory`,err:1};S.cwd=p;return{out:''}}
   case 'mkdir':{for(const x of a.slice(1).filter(x=>!x.startsWith('-'))){const p=lp(x);if(S.fs[p]&&!a.includes('-p'))return{out:`mkdir: cannot create directory '${x}': File exists`,err:1};S.fs[p]={d:1}}return{out:''}}
   case 'touch':{for(const x of a.slice(1)){const p=lp(x);if(!S.fs[p])S.fs[p]={c:''}}return{out:''}}
   case 'cat':{let r='';for(const x of a.slice(1)){const f=S.fs[lp(x)];if(!f)return{out:`cat: ${x}: No such file or directory`,err:1};if(f.d)return{out:`cat: ${x}: Is a directory`,err:1};r+=f.c}return{out:r.replace(/\n$/,'')}}
   case 'rm':{for(const x of a.slice(1).filter(x=>!x.startsWith('-'))){const p=lp(x);if(!S.fs[p])return{out:`rm: cannot remove '${x}': No such file or directory`,err:1};for(const k of Object.keys(S.fs))if(k===p||k.startsWith(p+'/'))delete S.fs[k]}return{out:''}}
   case 'cp':{const f=a.filter(x=>!x.startsWith('-')).slice(1);if(f.length<2)return{out:"cp: missing destination file operand",err:1};const src=lp(f[0]),dst0=lp(f[1]);if(!S.fs[src])return{out:`cp: cannot stat '${f[0]}': No such file or directory`,err:1};
    if(S.fs[src].d&&!a.includes('-r')&&!a.includes('-R'))return{out:`cp: omitting directory '${f[0]}'`,err:1};const dst=S.fs[dst0]&&S.fs[dst0].d&&!S.fs[src].d?dst0+'/'+base(src):dst0;
    for(const k of Object.keys(S.fs))if(k===src||k.startsWith(src+'/'))S.fs[dst+k.slice(src.length)]=JSON.parse(JSON.stringify(S.fs[k]));return{out:''}}
   case 'mv':{const f=a.filter(x=>!x.startsWith('-')).slice(1);if(f.length<2)return{out:"mv: missing destination file operand",err:1};const src=lp(f[0]),dst0=lp(f[1]);if(!S.fs[src])return{out:`mv: cannot stat '${f[0]}': No such file or directory`,err:1};const dst=S.fs[dst0]&&S.fs[dst0].d?dst0+'/'+base(src):dst0;
    for(const k of Object.keys(S.fs))if(k===src||k.startsWith(src+'/')){S.fs[dst+k.slice(src.length)]=S.fs[k];delete S.fs[k]}return{out:''}}
   case 'ln':{const f=a.filter(x=>!x.startsWith('-')).slice(1);if(f.length<2)return{out:'ln: missing file operand',err:1};const src=lp(f[0]);if(!S.fs[src])return{out:`ln: failed to access '${f[0]}': No such file or directory`,err:1};S.fs[lp(f[1])]={c:S.fs[src].c,link:f[0]};return{out:''}}
   case 'more':case 'less':case 'head':case 'tail':{const fl=a.slice(1).filter(x=>!x.startsWith('-')&&!/^\d+$/.test(x));let r='';for(const x of fl){const g=S.fs[lp(x)];if(!g)return{out:`${c}: ${x}: No such file or directory`,err:1};r+=g.c}let ls=r.replace(/\n$/,'').split('\n');if(c==='head')ls=ls.slice(0,10);if(c==='tail')ls=ls.slice(-10);return{out:ls.join('\n')}}
   case 'cal':{const d=new Date();const m=d.toLocaleString('en',{month:'long'})+' '+d.getFullYear();const first=new Date(d.getFullYear(),d.getMonth(),1).getDay();const days=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();let o=' '.repeat(Math.max(0,Math.floor((20-m.length)/2)))+m+'\nSu Mo Tu We Th Fr Sa\n'+'   '.repeat(first);for(let i=1;i<=days;i++){o+=String(i).padStart(2)+((first+i)%7?' ':'\n')}return{out:o.trimEnd()}}
   case 'uptime':return{out:` ${new Date().toTimeString().slice(0,8)} up  2:14,  2 users,  load average: 0.31, 0.42, 0.40`};
   case 'w':return{out:` ${new Date().toTimeString().slice(0,8)} up  2:14,  2 users,  load average: 0.31, 0.42, 0.40\nUSER     TTY      FROM              LOGIN@   IDLE   JCPU   PCPU WHAT\ncloudera tty1     :0               08:30    2:14m  1:02   0.10s /usr/bin/gnome-session\ncloudera pts/0    :0.0             08:31    0.00s  0.05s  0.00s w`};
   case 'df':return{out:'Filesystem           1K-blocks     Used Available Use% Mounted on\n/dev/mapper/vg_quickstart-lv_root\n                      55574096 17895212  34845308  34% /\ntmpfs                  3976304      476   3975828   1% /dev/shm\n/dev/sda1               495844    77840    392404  17% /boot'};
   case 'du':{const p=lp(a.filter(x=>!x.startsWith('-'))[1]||'.');const n=Object.keys(S.fs).filter(k=>k===p||k.startsWith(p+'/')).reduce((t,k)=>t+(S.fs[k].c||'').length,0);return{out:`${Math.max(4,Math.ceil(n/1024)*4)}\t${a.filter(x=>!x.startsWith('-'))[1]||'.'}`}}
   case 'free':return{out:'             total       used       free     shared    buffers     cached\nMem:       7952608    6102340    1850268       2148     160304    2215504\n-/+ buffers/cache:    3726532    4226076\nSwap:      8388604          0    8388604'};
   case 'whereis':return{out:`${a[1]||''}: /usr/bin/${a[1]||''} /usr/lib/${a[1]||''} /usr/share/man/man1/${a[1]||''}.1.gz`};
   case 'which':return{out:a[1]?`/usr/bin/${a[1]}`:''};
   case 'man':return{out:a[1]?`${(a[1]||'').toUpperCase()}(1)                    User Commands                    ${(a[1]||'').toUpperCase()}(1)\n\nNAME\n       ${a[1]} - (manual page for ${a[1]}; press q to quit on the real VM)`:'What manual page do you want?',err:!a[1]};
   case 'finger':return{out:`Login: ${a[1]||'cloudera'}                       Name: ${a[1]||'cloudera'}\nDirectory: /home/${a[1]||'cloudera'}                Shell: /bin/bash\nOn since ${new Date().toDateString()} on tty1 from :0\nNo mail.\nNo Plan.`};
   case 'chmod':{if(a.length<3)return{out:'chmod: missing operand',err:1};const g=S.fs[lp(a[2])];if(!g)return{out:`chmod: cannot access '${a[2]}': No such file or directory`,err:1};g.mode=a[1];return{out:''}}
   case 'python':case 'python2':case 'python3':return pipeline(line,ui);
   case 'pig':{if(a.includes('-x')&&a[a.indexOf('-x')+1]==='local')return pigStart(true);if(a.includes('-version'))return{out:'Apache Pig version 0.12.0-cdh5.13.0 (rexported)'};return pigStart(false)}
   case 'gedit':case 'nano':case 'vi':case 'vim':{if(!a[1])return{out:'Please give a file name, e.g. gedit staff.txt',err:1};ui.edit(lp(a[1]),S.fs[lp(a[1])]?.c||'');return{out:''}}
   case 'service':case 'systemctl':{let[n,act]=c==='systemctl'?[a[2],a[1]]:[a[1],a[2]];n=(n||'').replace(/\.service$/,'');if(!(n in S.svc))return{out:`${n||'service'}: unrecognized service`,err:1};const nm=SVCNAME[n]||n;
    if(act==='status')return{out:S.svc[n]?`${nm} is running                     [  OK  ]`:`${nm} is not running                 [FAILED]`,err:!S.svc[n]};
    if(act==='stop'){S.svc[n]=0;return{out:`Stopping ${nm}:        [  OK  ]`}}
    if(act==='start'){S.svc[n]=1;return{out:`Starting ${nm}:        [  OK  ]`}}
    if(act==='restart'){S.svc[n]=1;return{out:`Stopping ${nm}:        [  OK  ]\nStarting ${nm}:        [  OK  ]`}}
    return{out:`Usage: service ${n} {start|stop|restart|status}`,err:1}}
   case 'jps':return{out:[['hbase-master','HMaster'],['hbase-regionserver','HRegionServer'],['zookeeper-server','QuorumPeerMain'],['hadoop-hdfs-namenode','NameNode'],['hadoop-hdfs-datanode','DataNode']].filter(([s])=>S.svc[s]).map(([,n],i)=>(2100+i*137)+' '+n).join('\n')+'\n3999 Jps'};
   case 'hdfs':case 'hadoop':{
    if(a[1]==='dfsadmin'){const d=c==='hadoop'?'DEPRECATED: Use of this script to execute hdfs command is deprecated.\nInstead use the hdfs command for it.\n\n':'';const i=a.indexOf('-safemode');
     if(i<0)return{out:d+'Usage: hdfs dfsadmin [-safemode enter | leave | get | wait] ...',err:1};const act=a[i+1];
     if(act==='leave'){S.safe=false;return{out:d+'Safe mode is OFF'}}if(act==='enter'){S.safe=true;return{out:d+'Safe mode is ON'}}if(act==='get'||act==='wait')return{out:d+'Safe mode is '+(S.safe?'ON':'OFF')};return{out:d+'Usage: hdfs dfsadmin [-safemode enter | leave | get | wait]',err:1}}
    if(a[1]==='fs'||a[1]==='dfs')return hdfsCmd(a.slice(2),c==='hadoop'&&a[1]==='dfs');
    if(c==='hadoop'&&a[1]==='version')return{out:'Hadoop 2.6.0-cdh5.13.0'};
    return{out:`Usage: ${c} [--config confdir] COMMAND\n  fs / dfs     run a filesystem command\n  dfsadmin     run a DFS admin client`,err:!!a[1]}}
   case 'sqoop':{const r=sqoop(a.slice(1));return r}
   case 'hbase':{if(a[1]!=='shell')return{out:'Usage: hbase [<options>] <command> [<args>]\nCommands:\n  shell           Run the HBase shell\n  version         Print the version',err:!!a[1]};return{mode:'hbase',out:"HBase Shell; enter 'help<RETURN>' for list of supported commands.\nType \"exit<RETURN>\" to leave the HBase Shell\nVersion 1.2.0-cdh5.13.0, rUnknown, Wed Oct  4 11:16:18 PDT 2017"}}
   case 'hive':return{mode:'hive',out:'\nLogging initialized using configuration in file:/etc/hive/conf.dist/hive-log4j.properties\nWARNING: Hive CLI is deprecated and migration to Beeline is recommended.'};
   case 'mysql':{const u=a.includes('-u')?a[a.indexOf('-u')+1]:a.find(x=>x.startsWith('-u'))?.slice(2)||'cloudera';const pw=a.find(x=>/^-p./.test(x));const ask=a.includes('-p');const db=a.slice(1).filter((x,i,arr)=>!x.startsWith('-')&&arr[i-1]!=='-u')[0];
    if(!svcUp('mysqld'))return{out:"ERROR 2002 (HY000): Can't connect to local MySQL server through socket '/var/lib/mysql/mysql.sock' (2)",err:1};
    if(ask)return{pw:{u,db}};
    return mysqlLogin(u,pw?pw.slice(2):'',db)}
   case 'exit':case 'logout':return{out:'(this is the lab machine’s main terminal, it stays open)'};
   case 'beeline':return{out:'Beeline is not simulated here. Use: hive',err:1};
   default:return{out:`bash: ${c}: command not found`,err:1}}}
 function mysqlLogin(u,pw,db){if(u!=='root'||pw!=='cloudera')return{out:`ERROR 1045 (28000): Access denied for user '${u}'@'localhost' (using password: ${pw?'YES':'NO'})`,err:1};
  if(db&&!S.my[db])return{out:`ERROR 1049 (42000): Unknown database '${db}'`,err:1};S.mydb=db||null;
  return{mode:'mysql',out:"Welcome to the MySQL monitor.  Commands end with ; or \\g.\nYour MySQL connection id is 42\nServer version: 5.1.73 Source distribution\n\nType 'help;' or '\\h' for help. Type '\\c' to clear the current input statement."}}

 /* ================= HBase wrapper ================= */
 const NEED_RS=/^(put|get|scan|count|delete|deleteall|truncate)\b/;
 function hbase(line){const c=line.trim();if(/^(exit|quit)$/.test(c))return{mode:'linux',out:''};if(c==='clear')return{clear:1};
  if(!/^(help|import|version|whoami)\b/.test(c)&&c){if(!svcUp('zookeeper-server')||!svcUp('hbase-master'))return{out:(c.startsWith('list')?'TABLE\n\n':'')+"ERROR: Can't get master address from ZooKeeper; znode data == null",err:1};
   if(!svcUp('hbase-regionserver')&&NEED_RS.test(c))return{out:'ERROR [main] client.AsyncProcess: Failed to get region location\njava.net.ConnectException: Connection refused\n\nERROR: Failed 1 action: ConnectException: 1 time,',err:1};
   if(!svcUp('hbase-regionserver')&&/^status/.test(c))return{out:'1 active master, 0 backup masters, 0 servers, 1 dead, 0.0000 average load'}}
  return HB.run(line)}

 /* ================= session (modes, buffers) ================= */
 const sess={mode:'linux',buf:'',pw:null};
 function prompt(){if(sess.pw)return'Enter password: ';if(sess.mode==='hbase')return HB.prompt();if(sess.mode==='mysql')return sess.buf?'    -> ':'mysql> ';if(sess.mode==='hive')return sess.buf?'    > ':((S.hset||{})['hive.cli.print.current.db']==='true'?`hive (${S.hvdb||'default'})> `:'hive> ');if(sess.mode==='pig')return sess.buf?'>> ':'grunt> ';return`[cloudera@quickstart ${S.cwd===HOME?'~':base(S.cwd)}]$ `}
 function exec(line,ui){let r;
  if(sess.pw){const{u,db}=sess.pw;sess.pw=null;r=mysqlLogin(u,line,db)}
  else if(sess.mode==='linux'){r=linux(line,ui);if(r.pw){sess.pw=r.pw;r={out:''}}}
  else if(sess.mode==='hbase')r=hbase(line);
  else if(sess.mode==='pig')r=pig(line);
  else{const my=sess.mode==='mysql';const t=line.trim();
   if(!sess.buf&&/^(exit|quit|\\q)$/i.test(t)&&my){r={mode:'linux',out:'Bye'}}
   else if(/^\\c$/.test(t)){sess.buf='';r={out:''}}
   else if(!my&&!sess.buf&&/^(exit|quit)$/i.test(t)){r={out:'(Hive waits for a semicolon. Type exit; to leave Hive.)',err:1}}
   else{sess.buf+=(sess.buf?'\n':'')+line;const{done,rest}=splitStmts(sess.buf+(my&&/\\g\s*$/.test(sess.buf)?';':'').replace(/\\g\s*;?$/,';'));sess.buf=rest.trim()?rest:'';
    const outs=[];let err=0,mode=null;for(const st of done){if(/^(exit|quit)$/i.test(st)){mode='linux';if(my)outs.push('Bye');break}if(/^clear$/i.test(st)){continue}const x=runSQL(sess.mode,st);outs.push(x.out);if(x.err)err=1}
    r={out:outs.join('\n\n'),err,mode}}}
  if(r.mode){sess.mode=r.mode;sess.buf=''}
  save();return r}
 function quick(kind){const R=c=>HB.run(c,true);const my=(db,t,cols,rows)=>{S.my[db]=S.my[db]||{t:{}};S.my[db].t[t]={cols,rows}};const hv=(db,t,cols,rows,delim)=>{S.hv[db]=S.hv[db]||{t:{}};S.hv[db].t[t]={cols,rows,delim}};
  const drop=n=>{if(HB.tables()[n]){R(`disable '${n}'`);R(`drop '${n}'`)}};
  if(kind==='student'){drop('student');STUDENT.forEach(R)}
  if(kind==='employee'){drop('employee');EMP.forEach(R)}
  if(kind==='sales'){drop('SalesMaster');SALES.forEach(R)}
  if(kind==='bank'){drop('bankcustomer');BANK.forEach(R)}
  if(kind==='sq1'){my('bank1','customer',[{n:'customer_id',ty:'int',pk:1},{n:'customer_name',ty:'varchar'}],[[1001,'Ahmed'],[1002,'Khalid']]);hv('bank','customer',[{n:'customer_id',ty:'int'},{n:'customer_name',ty:'varchar'}],[])}
  if(kind==='sq2'){hv('hivedb','department',[{n:'deptid',ty:'int'},{n:'deptname',ty:'varchar'}],[[1,'IT'],[2,'Engg']],',');my('testdb','departments',[{n:'deptid',ty:'int'},{n:'deptname',ty:'varchar'}],[])}
  if(kind==='sq3'){S.fs[HOME+'/staff.txt']={c:'101,salim\n102,nasser\n'};my('db1','staff',[{n:'sid',ty:'int'},{n:'sname',ty:'varchar'}],[])}
  if(kind==='broken'){S.svc['zookeeper-server']=0;S.svc['hbase-master']=0;S.svc['hbase-regionserver']=0;S.safe=true}
  const LF=window.LABFILES||{};const put=(n,c)=>{S.fs[HOME+'/'+n]={c}};const hput=(n,c)=>{const p=hp(n);mkdirs(parent(p));S.hdfs[p]={c,t:NOW()}};
  if(kind==='mr'){put('sample10.txt',LF.SAMPLE10);put('mapword.py',LF.MAPWORD);put('wordred.py',LF.WORDRED);put('store1.txt',LF.STORE);put('mapstore.py',LF.MAPSTORE);put('redstore.py',LF.REDSTORE)}
  if(kind==='pig'){put('employee.txt',LF.EMPTXT);put('dept.csv',LF.DEPTPIG);put('student1',LF.STU1);put('employee.csv',LF.EMPCSV2);put('student2',LF.STU2);for(const[n,c]of[['employee.txt',LF.EMPTXT],['dept.csv',LF.DEPTPIG],['student1',LF.STU1],['employee.csv',LF.EMPCSV2],['student2',LF.STU2]])hput('pigfolder/'+n,c)}
  if(kind==='hivecsv'){put('employee.csv',LF.EMPCSV);put('dept.csv',LF.DEPTCSV);put('emp2.csv',LF.EMP2);put('emp4.csv',LF.EMP2)}
  if(kind==='mockA'){put('staff.csv','1,Salim,IT,3000\n2,Huda,HR,4500\n3,Ali,IT,5200\n4,Maryam,Sales,2800\n5,Said,HR,3900\n');my('hr','emp',[{n:'id',ty:'int',pk:1},{n:'name',ty:'varchar'},{n:'salary',ty:'int'}],[[1,'Salim',3000],[2,'Huda',4500]]);my('hr','staff',[{n:'id',ty:'int'},{n:'name',ty:'varchar'},{n:'dept',ty:'varchar'},{n:'salary',ty:'int'}],[])}
  if(kind==='mockB'){put('marks.csv','1,Sara,BigData,88\n2,Omar,BigData,75\n3,Salma,VSS,91\n4,Nasser,VSS,67\n5,Sami,BigData,82\n');my('uni','student',[{n:'sid',ty:'int',pk:1},{n:'name',ty:'varchar'}],[[1,'Sara'],[2,'Omar']]);S.hv.uni=S.hv.uni||{t:{}}}
  if(kind==='mockC'){put('sales.csv','1,Laptop,Muscat,450\n2,Mouse,Sohar,15\n3,Phone,Muscat,220\n4,Desk,Nizwa,90\n5,Monitor,Sohar,130\n');hput('shop/sales.csv','1,Laptop,Muscat,450\n2,Mouse,Sohar,15\n3,Phone,Muscat,220\n4,Desk,Nizwa,90\n5,Monitor,Sohar,130\n');put('store1.txt',LF.STORE);put('mapstore.py',LF.MAPSTORE);put('redstore.py',LF.REDSTORE);my('shop','sales',[{n:'id',ty:'int',pk:1},{n:'item',ty:'varchar'},{n:'city',ty:'varchar'},{n:'amount',ty:'int'}],[[1,'Laptop','Muscat',450],[2,'Mouse','Sohar',15],[3,'Phone','Muscat',220]]);my('shop','sales2',[{n:'id',ty:'int',pk:1},{n:'item',ty:'varchar'},{n:'city',ty:'varchar'},{n:'amount',ty:'int'}],[])}
  save()}
 function putFile(p,c){S.fs[p]={c};const d=parent(p);if(d!==HOME&&!S.fs[d])S.fs[d]={d:1};save()}
 function putHdfs(p,c){const x=hp(p);mkdirs(parent(x));S.hdfs[x]={c,t:NOW()};save()}
 function hiveRun(stmts){for(const st of stmts){const r=runSQL('hive',st);if(r.err)return r}save();return{out:''}}
 function snapshot(){return{S,H:HB.tables(),mode:sess.mode}}
 return{exec,prompt,reset,load,save,quick,snapshot,sess,putFile,putHdfs,hiveRun,edit:(p,c)=>{S.fs[p]={c};save()}};
}
const LAB=makeLab('dojo-lab-v1');

/* ================= Token dictionary ================= */
const DICT={list:'Shows all tables',create:'Makes a new table: name, then column families',put:'Stores one cell: table, row key, family:column, value',scan:'Reads every row of a table',get:'Reads one row',delete:'Deletes one cell',deleteall:'Deletes a whole row',count:'Counts the rows',truncate:'Empties the table (disable + drop + recreate)',disable:'Takes the table offline (needed before drop/alter)',enable:'Brings the table back online',drop:'Deletes the table (disable first)',describe:'Shows the table’s family settings',alter:'Changes a family’s settings',status:'Shows masters and region servers',import:'Loads a Java filter class into the shell',FILTER:'Must be in CAPITALS',VERSIONS:'How many old values to keep/show',COMPRESSION:'GZ, SNAPPY or NONE',NAME:'The column family name',COLUMN:'Which column to read',sqoop:'The Sqoop tool',export:'Hadoop → database','import ':'Database → Hadoop','import-all-tables':'Imports every table of a database','list-databases':'Lists databases on the server','list-tables':'Lists tables in a database','--connect':'JDBC address of the database','--username':'Database user','--password':'Database password','--table':'The database table','--m':'Number of mappers (default 4)','--hive-import':'Load the data into Hive','--hive-table':'Which Hive table','--export-dir':'HDFS folder to export from','--target-dir':'HDFS folder to import into','--where':'Only rows that match (selective import)','--update-key':'Update rows with this key','--update-mode':'allowinsert = also insert new rows (upsert)','--input-fields-terminated-by':'Separator used in the files',hadoop:'Hadoop command',sudo:'Run as administrator',service:'Start/stop/restart a background service','-safemode':'HDFS safe mode switch',restart:'Stop then start',mysql:'MySQL client','-u':'User name','-pcloudera':'Password cloudera (no space)',hive:'Open the Hive shell','STORED':'STORED BY = the HBase storage handler',SERDEPROPERTIES:'Maps Hive columns to HBase family:column',TBLPROPERTIES:'Names the HBase table','-mkdir':'Make an HDFS folder','-put':'Copy a local file into HDFS'};
function tokens(cmd){const t=[];let cur='',q=null;for(const ch of cmd){if(q){cur+=ch;if(ch===q)q=null;continue}if(ch==="'"||ch==='"'){q=ch;cur+=ch;continue}if(/[\s,(){}]/.test(ch)){if(cur)t.push(cur);cur='';continue}cur+=ch}if(cur)t.push(cur);return t}
const meaning=tk=>{const b=tk.replace(/[;=>]/g,'');if(DICT[b])return DICT[b];if(b.startsWith('jdbc:'))return 'Server address/port/database';if(/^'.*'$/.test(b)){if(b.includes(':')&&!b.includes(' '))return 'family:column';return 'A quoted name or value'}if(/Filter$/.test(b))return 'Filter type';return null};

/* ================= Checking ================= */
const nq=s=>s.replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"');
function outsideQ(s,fn){let o='',buf='',q=null;for(const ch of s){if(q){o+=ch;if(ch===q)q=null;continue}if(ch==="'"||ch==='"'){o+=fn(buf);buf='';q=ch;o+=ch;continue}buf+=ch}return o+fn(buf)}
const normH=s=>outsideQ(nq(s).trim().replace(/;+$/,''),x=>x.replace(/\s+/g,'')).replace(/"/g,"'");
const normSQL=s=>outsideQ(nq(s).trim().replace(/;+\s*$/,''),x=>x.toLowerCase().replace(/\s+/g,'')).replace(/"/g,"'");
const normSH=s=>nq(s).trim().replace(/\s+/g,' ').replace(/\s*\|\s*/g,'|').replace(/;+$/,'').replace(/\/$/,'');
function sqParse(s){const t=[];let cur='',q=null;for(const ch of nq(s).replace(/\\\s*\n/g,' ').trim().replace(/;+$/,'')){if(q){if(ch===q)q=null;else cur+=ch;continue}if(ch==="'"||ch==='"'){q=ch;continue}if(/\s/.test(ch)){if(cur)t.push(cur);cur='';continue}cur+=ch}if(cur)t.push(cur);
 const r={head:t.slice(0,2).join(' '),opts:{},extra:[]};const alias={'-m':'--m','--num-mappers':'--m'};
 for(let i=2;i<t.length;i++){let k=t[i];if(/^-{1,2}\w/.test(k)){k=alias[k]||k;const v=t[i+1];if(v!==undefined&&!/^-{1,2}\w/.test(v)){r.opts[k]=v;i++}else r.opts[k]=true}else r.extra.push(k)}return r}
function check(step,typed){const c=[step.cmd,...(step.alt||[])];let first=null;for(const x of c){const r=check1({...step,cmd:x},typed);if(r.ok)return r;if(!first)first=r}return first}
function check1(step,typed){
 const exp=step.cmd;
 if(step.m==='sqoop'){const a=sqParse(typed),b=sqParse(exp),probs=[];
  if(a.head!==b.head)probs.push(`Start with <code>${esc(b.head)}</code> (you typed <code>${esc(a.head||'—')}</code>)`);
  for(const k in b.opts){if(!(k in a.opts))probs.push(`Missing <code>${esc(k)}</code>`);else if(a.opts[k]!==b.opts[k])probs.push(`<code>${esc(k)}</code> has the wrong value: <code>${esc(a.opts[k])}</code>`)}
  for(const k in a.opts)if(!(k in b.opts))probs.push(`Not needed here or misspelled: <code>${esc(k)}</code>`);
  for(const x of a.extra)probs.push(`Unexpected word <code>${esc(x)}</code>`);
  return{ok:!probs.length,probs}}
 const f=step.m==='hbase'?normH:(step.m==='mysql'||step.m==='hive'||step.m==='pig')?normSQL:normSH;
 return{ok:f(typed)===f(exp)}}
function firstDiff(a,b){let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;return i}

/* ================= Progress ================= */
let P=store.get('dojo-v1',{xp:0,steps:{},best:0,mode:'learn'});
const save=()=>store.set('dojo-v1',P);
function addXP(n,el){P.xp+=n;save();paintXP();if(el&&!RM){const r=el.getBoundingClientRect(),d=document.createElement('div');d.className='pop';d.textContent='+'+n+' XP';d.style.left=(r.left+r.width/2-30)+'px';d.style.top=(r.top-10)+'px';document.body.appendChild(d);setTimeout(()=>d.remove(),950)}}
function paintXP(){const lv=Math.floor(P.xp/250)+1;$('#lvl').textContent=lv;$('#xpTxt').textContent=P.xp+' XP';$('#xpBar').style.width=(P.xp%250)/2.5+'%'}
const stepState=k=>P.steps[k]||{};
function mark(k,mode){const s=P.steps[k]=P.steps[k]||{};s[mode]=1;save()}

/* ================= Terminal widget ================= */
function makeTerm(host,title){
 host.innerHTML=`<div class="term"><div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span>${esc(title)}</span><em class="tm"></em></div><div class="log" aria-live="polite"></div><div class="inrow"><span class="pr"></span><div class="field"><div class="ghost"></div><textarea rows="1" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Type the command"></textarea></div></div></div>`;
 const el=host.firstChild,log=el.querySelector('.log'),pr=el.querySelector('.pr'),gh=el.querySelector('.ghost'),ta=el.querySelector('textarea');
 const T={el,log,ta,target:'',showGhost:false,onEnter:null,
  prompt(p){pr.textContent=p},
  paint(){const v=ta.value,t=T.target;let h='';
   for(let i=0;i<v.length;i++){const c=v[i];if(!T.showGhost&&!T.diffAt)h+=esc(c);else if(T.showGhost&&i<t.length)h+=`<span class="${c===t[i]?'ok':'no'}">${c===' '&&c!==t[i]?'&nbsp;':esc(c)}</span>`;else if(T.diffAt!=null&&i>=T.diffAt)h+=`<span class="no">${esc(c)}</span>`;else h+=T.showGhost?`<span class="ex">${esc(c)}</span>`:esc(c)}
   if(T.showGhost&&v.length<t.length)h+=`<span class="nx">${esc(t[v.length])}</span><span class="rest">${esc(t.slice(v.length+1))}</span>`;
   gh.innerHTML=h||'&#8203;';ta.style.height=gh.offsetHeight+'px'},
  print(text,cls='o'){if(text==null||text==='')return;const d=document.createElement('div');d.className='ln '+cls;d.textContent=text;log.appendChild(d);log.scrollTop=log.scrollHeight},
  echo(p,cmd){const d=document.createElement('div');d.className='ln';d.innerHTML=`<span class="p">${esc(p)}</span>${esc(cmd)}`;log.appendChild(d);log.scrollTop=log.scrollHeight},
  clear(){log.innerHTML=''},
  set(v){ta.value=v;T.diffAt=null;T.paint()},
  focus(){ta.focus({preventScroll:true})},
  good(){el.classList.remove('good');void el.offsetWidth;el.classList.add('good');setTimeout(()=>el.classList.remove('good'),900)},
  bad(){el.classList.remove('shake');void el.offsetWidth;el.classList.add('shake')}};
 ta.addEventListener('input',()=>{T.diffAt=null;T.paint()});
 ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();T.onEnter&&T.onEnter(ta.value)}else if(T.onKey)T.onKey(e)});
 el.querySelector('.log').addEventListener('click',()=>T.focus());
 new ResizeObserver(()=>T.paint()).observe(gh.parentElement);
 T.paint();return T}

