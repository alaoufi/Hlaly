const test=require('node:test'); const assert=require('node:assert/strict');
const L=require('../logic.js'); const fs=require('node:fs'); const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
test('ترحيل بيانات قديمة ناقصة بلا ضياع',()=>{
 const input={animals:[{id:1,number:'48',gender:'أنثى',future_field:'يبقى'},{id:2,name:'بلا رقم'}],
  births:[{id:3,mother:1}],types:[{id:4,key:'goat'}],notes:[{id:5,title:'قديمة'}]};
 const {tables,report}=L.migrateLocalTables(input);
 assert.equal(report.ok,true); assert.equal(report.totalBefore,5); assert.equal(report.totalAfter,5);
 assert.equal(tables.animals[0].code,'48'); assert.equal(tables.animals[0].sex,'female');
 assert.equal(tables.animals[0].future_field,'يبقى'); assert.equal(tables.animals[1].code,'');
 assert.ok('tag_color' in tables.animals[1] && 'joined_date' in tables.animals[1]);
 assert.equal(tables.births[0].mother_id,1); assert.ok(report.addedFields>0 && report.upgraded>=3);
 assert.match(app,/نسخة قبل الترحيل/); assert.match(app,/عدّادات|totalBefore/);
});
test('تحكم الإنترنت لا يظهر إلا ل101 أو مفتوح له برقم الاشتراك',()=>{
 assert.equal(L.internetControlAllowed(null),false);
 assert.equal(L.internetControlAllowed({subscription_number:102}),false);
 assert.equal(L.internetControlAllowed({subscription_number:101}),true);
 assert.equal(L.internetControlAllowed({subscription_number:102,internet_control_enabled:true}),true);
 assert.match(app,/internetControlAllowed\(\) \? \[\{ key: 'internetversion'/);
 assert.match(app,/\/admin\/internet-control/);
});
