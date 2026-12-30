/* Enterprise 2.0, single-device prototype. No company data is embedded. */
(function(){
"use strict";
const DBKEY="rdsb-enterprise-v2";
const $=id=>document.getElementById(id);
const uid=()=>Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10);
const money=x=>Number.isFinite(x)?rub(x):"—";
const clone=x=>JSON.parse(JSON.stringify(x));
const dateNow=()=>new Date().toISOString();
const empty=()=>({version:2,projects:[],shifts:[],employees:[],equipment:[],toolTypes:[],tools:[],supply:[],schedule:[],journal:[],documents:[],executiveDocs:[],secretaryTasks:[],secretaryRules:[],drafts:{},activeProject:"",accessPolicy:null});
const collectionKeys=["projects","shifts","employees","equipment","toolTypes","tools","supply","schedule","journal","documents","executiveDocs","secretaryTasks","secretaryRules"];
let db=empty();
function validateDB(x){
 if(!x||x.version!==2)throw Error("Некорректная база");for(let k of ["documents","executiveDocs","secretaryTasks","secretaryRules"])if(!Array.isArray(x[k]))x[k]=[];if(!collectionKeys.every(k=>Array.isArray(x[k])))throw Error("Некорректная база");
 for(const k of collectionKeys){if(x[k].length>20000||x[k].some(r=>!r||typeof r!=="object"||typeof r.id!=="string"))throw Error("Некорректные записи: "+k);if(new Set(x[k].map(r=>r.id)).size!==x[k].length)throw Error("Дубли ID: "+k)}
 if(!x.drafts||typeof x.drafts!=="object")x.drafts={};
 return x;
}
try{const raw=localStorage.getItem(DBKEY);if(raw)db=validateDB(JSON.parse(raw))}catch(e){console.error("База не прочитана",e)}
function persist(){try{localStorage.setItem(DBKEY,JSON.stringify(db));return true}catch(e){alert("Не удалось сохранить данные. Сделайте резервную копию.");return false}}
const project=id=>db.projects.find(p=>p.id===id);
const employee=id=>db.employees.find(p=>p.id===id);
const toolType=id=>db.toolTypes.find(p=>p.id===id);
const projectName=id=>project(id)?.name||"Без объекта";
const employeeName=id=>employee(id)?.name||"Не назначен";
function opts(list,value,label,selected="",placeholder="Выберите…"){return '<option value="">'+esc(placeholder)+'</option>'+list.map(x=>'<option value="'+esc(value(x))+'" '+(String(value(x))===String(selected)?"selected":"")+'>'+esc(label(x))+'</option>').join("")}
const projectOpts=(selected="",all=false)=>opts(db.projects.filter(p=>all||p.status!=="Архив"),p=>p.id,p=>p.name,selected,"Выберите объект");
const employeeOpts=(selected="")=>opts(db.employees.filter(e=>e.active!==false||e.id===selected),e=>e.id,e=>e.name,selected,"Не назначен");
const noRows=(label)=>'<div class="enterprise-empty">'+esc(label)+'</div>';
function item(title,details,actions="",pill=""){return '<article class="enterprise-item"><div class="line"><h3>'+esc(title)+'</h3>'+pill+'</div>'+details+(actions?'<div class="actions">'+actions+'</div>':"")+'</article>'}
const pill=(v,c="")=>'<span class="enterprise-pill '+c+'">'+esc(v)+'</span>';
const action=(text,type,id)=>'<button data-op="'+esc(type)+'" data-id="'+esc(id)+'">'+esc(text)+'</button>';
const field=(name,label,kind="text",value="",extra="")=>'<label>'+esc(label)+'<input name="'+esc(name)+'" type="'+kind+'" value="'+esc(value??"")+'" '+extra+'></label>';
const select=(name,label,options)=>'<label>'+esc(label)+'<select name="'+name+'">'+options+'</select></label>';
const area=(name,label,v="")=>'<label class="wide">'+esc(label)+'<textarea name="'+name+'">'+esc(v)+'</textarea></label>';
const choices=(arr,value="")=>arr.map(x=>'<option '+(x===value?"selected":"")+'>'+esc(x)+'</option>').join("");
const projectHeader=(title,desc)=>'<div class="enterprise-header"><h2>'+esc(title)+'</h2><button class="enterprise-link" data-op="navigate" data-id="home">Главная</button></div>'+(desc?'<p class="help">'+esc(desc)+'</p>':"");
const form=(type,html,id="")=>'<form class="enterprise-form panel" data-form="'+type+'" data-id="'+esc(id)+'">'+html+'<button class="primary wide" type="submit">Сохранить</button></form>';
const val=(f,k)=>String(f.get(k)||"").trim();
const num=(f,k)=>val(f,k)===""?null:n(val(f,k));
const textline=(label,v)=>'<p>'+esc(label)+': '+esc(v??"—")+'</p>';
let editing={};
const screens=["home","projects","history","staff","equipment","inventory","supply","schedule","journal"];
function renderHome(){
 const a=db.shifts.filter(s=>s.status==="Закрыта"), planned=a.reduce((t,s)=>t+(s.plannedBudget||0),0), actual=a.reduce((t,s)=>t+(s.actualBudget||0),0);
 const actualCosts=a.filter(s=>Number.isFinite(s.actualCost)), cost=actualCosts.reduce((t,s)=>t+s.actualCost,0), limit=actualCosts.reduce((t,s)=>t+s.actualBudget,0);
 $("home").innerHTML=projectHeader("Управление предприятием","Локальный режим главного инженера · данные только на устройстве")+
 '<div class="cards"><div class="stat"><span>Объекты</span><b>'+db.projects.filter(p=>p.status!=="Архив").length+'</b></div><div class="stat"><span>Закрытые смены</span><b>'+a.length+'</b></div><div class="stat"><span>Выполнение лимита</span><b>'+ (planned?fmt(actual/planned*100,1)+"%":"—")+'</b></div><div class="stat"><span>Резерв по учтённым затратам</span><b>'+ (actualCosts.length?money(limit-cost):"—")+'</b></div></div>'+
 '<div class="enterprise-grid">'+[
 ["itr","ИТР",db.employees.filter(e=>/инженер|производитель работ|прораб|геодез|ПТО/i.test(e.position||"")).length,"ПТО, прорабы, геодезия, проекты"],["projects","Объекты",db.projects.length,"Договоры, сроки, объёмы"],["secretary","Секретарь",db.secretaryTasks.filter(t=>t.status!=="Закрыто").length,"Поручения, отчёты, объяснения"],["plan","Сменное задание","→","План и фактические объёмы"],["history","История смен",db.shifts.length,"План-факт и затраты"],["staff","Персонал",db.employees.filter(x=>x.active!==false).length,"Бригады, разряды, навыки"],["equipment","Техника",db.equipment.length,"Машины и закрепление"],["inventory","Инструмент",db.tools.length,"Инвентаризация и ответственные"],["supply","Снабжение",db.supply.filter(x=>x.status!=="Получено"&&x.status!=="Отменена").length,"Заявки и поставки"],["schedule","График",db.schedule.filter(x=>x.status!=="Выполнено").length,"Сроки и задачи"],["journal","Журнал работ",db.journal.length,"Записи по объектам"],["catalog","Расценки",config?rates.length:"—","Локальный справочник"],["tariff","Тарифы","50/20/30","Оплата и KPI"],["settings","Настройки","↗","Импорт и резервная копия"]
 ].map(([id,t,count,desc])=>'<button class="enterprise-card" data-op="navigate" data-id="'+id+'"><strong>'+t+'</strong><span class="big">'+count+'</span><small>'+desc+'</small></button>').join("")+'</div>';
}
function renderProjects(){
 let p=project(editing.projects)||{};
 let summary=db.projects.map(p=>{
 const ss=db.shifts.filter(s=>s.projectId===p.id), closed=ss.filter(s=>s.status==="Закрыта"), done=closed.reduce((v,s)=>v+s.actualBudget,0);
 const cost=closed.filter(s=>Number.isFinite(s.actualCost)).reduce((v,s)=>v+s.actualCost,0);
 let detail=textline("Договор",p.contract||"—")+textline("Срок",p.deadline||"—")+textline("Внутренний объём выполненных работ в руб.",money(done))+textline("Учтённые прямые затраты",money(cost));
 const works=(p.works||[]).map(w=>{const fact=closed.flatMap(s=>s.works||[]).filter(r=>r.id===w.workId).reduce((s,r)=>s+r.actual,0);return '<p>'+esc(R(w.workId)?.name||("Позиция "+w.workId))+' · '+fmt(fact,2)+' / '+fmt(w.qty,2)+' '+esc(R(w.workId)?.unit||"")+'</p>'}).join("");
 detail+=works;
 return item(p.name,detail,action("Смена","switchProject",p.id)+action("Редактировать","editProject",p.id)+action("Объёмы","projectWorks",p.id),pill(p.status||"В работе",p.status==="Архив"?"warn":"good"))
 }).join("");
 $("projects").innerHTML=projectHeader("Объекты","Объёмы по ВДЦ добавляются из локального справочника. Договорная рентабельность не рассчитывается из внутреннего лимита.")+form("project",field("name","Объект / литер","text",p.name,"required")+field("contract","Номер договора","text",p.contract)+field("deadline","Срок окончания","date",p.deadline)+select("status","Состояние",choices(["В работе","Планируется","Завершён","Архив"],p.status||"В работе"))+area("notes","Примечание",p.notes),p.id)+ (summary||noRows("Добавьте первый объект."));
 const wp=project(editing.projectWorks);
 if(wp){$("projects").innerHTML+='<div class="panel"><h3>Плановые объёмы: '+esc(wp.name)+'</h3>'+(!config?'<p class="enterprise-note">Сначала импортируйте справочник расценок.</p>':form("projectWork",select("workId","Позиция",opts(rates,r=>r.id,r=>r.id+" · "+r.name))+field("qty","Объём по ВДЦ","number","",'min="0" step="0.01" required'),wp.id))+'</div>'}
}
let planSwitching=false;
const baseSave=save;
save=function(){baseSave();if(!planSwitching&&db.activeProject){db.drafts[db.activeProject]=clone(state);persist()}};
function switchProject(id){
 if(!project(id)&&id!=="")return;$("actualPanel").classList.add("hide");$("actualComment").value="";["actualLabor","actualMachine","actualOther"].forEach(x=>$(x).value="");
 if(db.activeProject)db.drafts[db.activeProject]=clone(state);
 db.activeProject=id;planSwitching=true;
 state=id&&db.drafts[id]?sanitize(db.drafts[id]):defaults();syncInputs();renderAll();baseSave();planSwitching=false;persist();renderPlan();
}
function renderPlan(){
 $("projectSelect").innerHTML=projectOpts(db.activeProject);
 $("shiftPeople").innerHTML=db.employees.filter(e=>e.active!==false&&/рабоч|машинист|водител/.test(e.position||"")).map(e=>'<label style="display:block;margin:7px 0"><input type="checkbox" class="shift-person" value="'+esc(e.id)+'" '+((db.drafts[db.activeProject]?.people||[]).includes(e.id)?"checked":"")+'> '+esc(e.name)+' · '+esc(e.position)+'</label>').join("")||'<p class="help">Импортируйте персонал, чтобы отметить присутствующих.</p>';
}
function renderActual(){
 $("actualWorkRows").innerHTML=state.works.map((w,i)=>'<tr><td>'+esc(R(w.id).name)+'</td><td>'+fmt(w.qty,2)+' '+esc(R(w.id).unit)+'</td><td><input class="actual-qty" type="number" min="0" step="0.01" aria-label="Факт '+(i+1)+'" placeholder="Объём"></td></tr>').join("");
 $("actualPanel").classList.remove("hide");
}
function closeShift(){
 if(!db.activeProject||!project(db.activeProject)){alert("Выберите объект.");return}
 if(!config||!state.works.length){alert("Добавьте работы из справочника.");return}
 let inputs=[...document.querySelectorAll(".actual-qty")];if(inputs.length!==state.works.length||inputs.some(i=>i.value===""||!Number.isFinite(+i.value)||+i.value<0)){alert("Заполните фактический объём по каждой работе.");return}
 let c=calc(),costInputs=["actualLabor","actualMachine","actualOther"].map(k=>$(k).value);
 let complete=costInputs.every(x=>x!==""&&Number.isFinite(+x)&&+x>=0);
 if(!complete&&costInputs.some(x=>x!=="")){alert("Укажите все три статьи фактических затрат или оставьте их пустыми.");return}
 let works=state.works.map((w,i)=>({id:w.id,name:R(w.id).name,unit:R(w.id).unit,rate:R(w.id).rate,plan:w.qty,actual:n(inputs[i].value)}));
 let people=[...document.querySelectorAll(".shift-person:checked")].map(x=>x.value);
 if(!confirm("Сохранить закрытую смену в историю?"))return;
 db.shifts.unshift({id:uid(),projectId:db.activeProject,date:state.date,foreman:state.foreman,status:"Закрыта",plannedBudget:c.budget,plannedCost:c.cost,actualBudget:works.reduce((v,w)=>v+w.rate*w.actual,0),actualCost:complete?costInputs.reduce((v,x)=>v+(+x),0):null,actualLabor:complete?+costInputs[0]:null,actualMachine:complete?+costInputs[1]:null,actualOther:complete?+costInputs[2]:null,works,people,comment:$("actualComment").value,createdAt:dateNow(),draft:clone(state)});
 if(!persist()){db.shifts.shift();return} 
 state=defaults();syncInputs();renderAll();save();$("actualPanel").classList.add("hide");$("actualComment").value="";["actualLabor","actualMachine","actualOther"].forEach(x=>$(x).value="");renderPlan();changeTab("history");
}
function renderHistory(){
 const filtered=db.shifts.filter(s=>!editing.historyFilter||s.projectId===editing.historyFilter);
 $("history").innerHTML=projectHeader("История смен","Фактический результат и затраты отделены от плановых. Суммы в пределах внутреннего лимита — не договорная прибыль.")+
 '<div class="panel"><div class="enterprise-form"><label>Объект<select id="historyFilter">'+opts(db.projects,p=>p.id,p=>p.name,editing.historyFilter||"","Все объекты")+'</select></label><button data-op="exportHistory" data-id="">Выгрузить CSV</button></div></div>'+
 (filtered.map(s=>item(s.date+" · "+projectName(s.projectId),textline("Прораб",s.foreman||"—")+textline("Плановый лимит",money(s.plannedBudget))+textline("Фактический лимит",money(s.actualBudget))+textline("Фактические затраты",money(s.actualCost))+textline("Резерв",Number.isFinite(s.actualCost)?money(s.actualBudget-s.actualCost):"Не рассчитан")+s.works.map(w=>'<p>'+esc(w.name)+' · '+fmt(w.actual,2)+' / '+fmt(w.plan,2)+' '+esc(w.unit)+'</p>').join("")+textline("Состав смены",s.people?.map(employeeName).join(", ")||"—")+textline("Комментарий",s.comment||"—"),"",pill("Закрыта","good"))).join("")||noRows("Закрытых смен пока нет."));
 $("historyFilter").value=editing.historyFilter||"";$("historyFilter").onchange=e=>{editing.historyFilter=e.target.value;renderHistory()};
}
function renderStaff(){
 let e=employee(editing.staff)||{};
 $("staff").innerHTML=projectHeader("Персонал","Реальные права пользователей будут проверяться сервером; это локальный справочник главного инженера.")+
 form("employee",field("name","ФИО","text",e.name,"required")+field("position","Должность","text",e.position,"required")+field("brigade","Бригада","text",e.brigade)+select("grade","Разряд",choices(["Не назначен","I","II","III","IV","V"],e.grade||"Не назначен"))+area("skills","Навыки",Array.isArray(e.skills)?e.skills.join(", "):e.skills||""),e.id)+
 (db.employees.map(e=>{let shifts=db.shifts.filter(s=>s.people?.includes(e.id)).length;return item(e.name,textline("Должность",e.position)+textline("Бригада / разряд",(e.brigade||"—")+" / "+(e.grade||"—"))+textline("Отмечено смен",shifts)+textline("Навыки",e.skills?.join?.(", ")||"—"),action("Редактировать","editEmployee",e.id)+action(e.active===false?"Восстановить":"Архивировать","toggleEmployee",e.id),pill(e.active===false?"Архив":e.accessRole==="enterprise_admin"?"Администратор":e.accessRole==="enterprise_management"?"Руководство":"Сотрудник",e.active===false?"warn":""))}).join("")||noRows("Импортируйте список сотрудников в настройках."));
}
function renderEquipment(){
 let m=db.equipment.find(x=>x.id===editing.equipment)||{};
 $("equipment").innerHTML=projectHeader("Техника","Фиксируйте принадлежность, оператора и состояние.")+
 form("equipment",field("name","Наименование","text",m.name,"required")+field("registration","Регистрационный номер","text",m.registration)+select("operatorId","Оператор",employeeOpts(m.operatorId))+select("projectId","Объект",projectOpts(m.projectId))+field("hourlyRate","Расчётная ставка ₽/час","number",m.hourlyRate,'min="0" step="0.01"')+select("status","Состояние",choices(["Не проверено","В работе","Свободна","Ремонт","Архив"],m.status||"Не проверено")),m.id)+
 (db.equipment.map(m=>item(m.name,textline("Номер",m.registration||"—")+textline("Оператор",employeeName(m.operatorId))+textline("Объект",projectName(m.projectId))+textline("Ставка",m.hourlyRate==null?"—":money(m.hourlyRate))+(m.needsRegistrationCheck?'<p class="enterprise-note">Регистрационный номер требует проверки.</p>':""),action("Редактировать","editEquipment",m.id),pill(m.status||"Не проверено"))).join("")||noRows("Техника не внесена."));
}
function renderInventory(){
 let t=db.tools.find(x=>x.id===editing.inventory)||{};
 $("inventory").innerHTML=projectHeader("Инструмент и малая механизация","Инвентарные остатки появляются только после регистрации фактических единиц. Выдача — только с ответственным сотрудником.")+
 '<div class="cards"><div class="stat"><span>Типы инструмента</span><b>'+db.toolTypes.length+'</b></div><div class="stat"><span>Учтено единиц</span><b>'+db.tools.length+'</b></div><div class="stat"><span>Выдано</span><b>'+db.tools.filter(t=>t.status==="Выдан").length+'</b></div><div class="stat"><span>В ремонте</span><b>'+db.tools.filter(t=>t.status==="В ремонте").length+'</b></div></div>'+
 form("tool",select("toolTypeId","Тип",opts(db.toolTypes,t=>t.id,t=>t.category+" · "+t.name,t.toolTypeId))+field("inventoryNumber","Инвентарный номер","text",t.inventoryNumber,"required")+field("brandModel","Марка / модель","text",t.brandModel)+field("serialNumber","Серийный номер","text",t.serialNumber)+select("projectId","Объект",projectOpts(t.projectId))+select("responsibleEmployeeId","Ответственный",employeeOpts(t.responsibleEmployeeId))+select("status","Статус",choices(["На складе","Выдан","В ремонте","Списан"],t.status||"На складе"))+select("condition","Состояние",choices(["Не проверено","Исправен","Неисправен"],t.condition||"Не проверено"))+field("lastInventoryAt","Дата инвентаризации","date",t.lastInventoryAt||today())+area("notes","Примечание",t.notes),t.id)+
 (db.tools.map(t=>item((toolType(t.toolTypeId)?.name||"Инструмент")+" · "+t.inventoryNumber,textline("Марка",t.brandModel||"—")+textline("Ответственный",employeeName(t.responsibleEmployeeId))+textline("Объект",projectName(t.projectId))+textline("Состояние",t.condition)+textline("Дата проверки",t.lastInventoryAt)+textline("Передач",t.history?.length||0),action("Передача / изменение","editTool",t.id)+action("История","toolHistory",t.id),pill(t.status,t.status==="Выдан"?"good":t.status==="В ремонте"?"warn":""))).join("")||noRows("Инвентаризация ещё не проведена. Фактическое количество неизвестно."))+
 '<div class="panel"><h3>Типы инструмента</h3>'+form("toolType",field("name","Наименование","text","","required")+field("category","Группа","text","","required"))+db.toolTypes.map(t=>'<p class="help">'+esc(t.category)+" · "+esc(t.name)+'</p>').join("")+'</div>';
}
function renderSupply(){
 let x=db.supply.find(x=>x.id===editing.supply)||{};
 $("supply").innerHTML=projectHeader("Снабжение","Заявки материалов с количеством, сроком и статусом.")+
 form("supply",select("projectId","Объект",projectOpts(x.projectId))+field("name","Материал","text",x.name,"required")+field("qty","Количество","number",x.qty,'min="0.01" step="0.01" required')+field("unit","Ед. изм.","text",x.unit,"required")+field("deadline","Необходимо к","date",x.deadline)+select("status","Статус",choices(["Заявка","В закупке","В пути","Получено","Отменена"],x.status||"Заявка"))+area("notes","Примечание",x.notes),x.id)+
 (db.supply.map(x=>item(x.name,textline("Объект",projectName(x.projectId))+textline("Количество",fmt(x.qty,2)+" "+x.unit)+textline("Срок",x.deadline||"—")+textline("Комментарий",x.notes||"—"),action("Редактировать","editSupply",x.id),pill(x.status,x.status==="Получено"?"good":""))).join("")||noRows("Заявок пока нет."));
}
function renderSchedule(){
 let x=db.schedule.find(x=>x.id===editing.schedule)||{};
 $("schedule").innerHTML=projectHeader("График производства","Календарные задачи по объектам с ответственным и датами.")+
 form("schedule",select("projectId","Объект",projectOpts(x.projectId))+field("name","Работа / задача","text",x.name,"required")+field("start","Начало","date",x.start,"required")+field("end","Окончание","date",x.end,"required")+select("responsible","Ответственный",employeeOpts(x.responsible))+select("status","Статус",choices(["План","Выполняется","Выполнено","Отложено"],x.status||"План"))+area("notes","Комментарий",x.notes),x.id)+
 (db.schedule.slice().sort((a,b)=>a.start.localeCompare(b.start)).map(x=>item(x.name,textline("Объект",projectName(x.projectId))+textline("Период",x.start+" — "+x.end)+textline("Ответственный",employeeName(x.responsible)),action("Редактировать","editSchedule",x.id),pill(x.status,x.status==="Выполнено"?"good":x.end<today()?"bad":""))).join("")||noRows("Добавьте задачи в календарь."));
}
function renderJournal(){
 $("journal").innerHTML=projectHeader("Журнал производства работ","Рабочие записи по объектам. Не заменяет официальный прошитый журнал без утверждения установленной формы.")+
 form("journal",select("projectId","Объект",projectOpts())+field("date","Дата","date",today(),"required")+select("authorId","Автор",employeeOpts())+area("text","Работы, замечания, обстоятельства"))+
 (db.journal.map(x=>item(x.date+" · "+projectName(x.projectId),textline("Автор",employeeName(x.authorId))+'<p style="white-space:pre-wrap">'+esc(x.text)+'</p>')).join("")||noRows("Записей пока нет."));
}

function renderITR(){
 const groups=[["ПТО",db.employees.filter(e=>/ПТО|производственно-техническ/i.test(e.position||""))],["Прорабы",db.employees.filter(e=>/прораб|производитель работ/i.test(e.position||""))],["Геодезия",db.employees.filter(e=>/геодез/i.test(e.position||""))],["Руководство ИТР",db.employees.filter(e=>/главный инженер|технический директор/i.test(e.position||""))]];
 $("itr").innerHTML=projectHeader("ИТР","Инженерно-технический персонал и документация")+
 '<div class="enterprise-grid">'+[["projects","Объекты",db.projects.length,"Договоры и объёмы"],["staff","Сотрудники ИТР","→","Карточки и подразделения"],["plan","Прорабы","→","Сменные задания"],["history","Отчётность",db.shifts.length,"План-факт"],["docs","Проекты и ведомости",db.documents.length,"Реестр и редакции"],["executive","Исполнительная",db.executiveDocs.length,"АОСР, схемы, испытания, комплектность"],["schedule","ПТО / геодезия",db.schedule.length,"Задачи, сроки, исполнители"],["journal","Журнал работ",db.journal.length,"Производственные записи"],["secretary","Поручения",db.secretaryTasks.length,"Контроль исполнения"]].map(([id,t,count,d])=>'<button class="enterprise-card" data-op="navigate" data-id="'+id+'"><strong>'+t+'</strong><span class="big">'+count+'</span><small>'+d+'</small></button>').join("")+'</div>'+
 '<div class="panel"><h3>Состав ИТР</h3>'+groups.map(([name,people])=>'<div class="enterprise-item"><h3>'+name+'</h3>'+(people.filter(e=>e.active!==false).map(e=>'<p>'+esc(e.name)+' · '+esc(e.position)+'</p>').join("")||'<p>Сотрудники пока не назначены.</p>')+'</div>').join("")+'</div>';
}
function renderExecutive(){
 let d=db.executiveDocs.find(x=>x.id===editing.executive)||{};
 let signed=db.executiveDocs.filter(x=>x.status==="Подписано"||x.status==="Передано").length;
 $("executive").innerHTML=projectHeader("Исполнительная документация","Реестр комплектов по объектам и участкам. Контроль подготовки, согласования и подписания.")+
 '<div class="cards"><div class="stat"><span>В реестре</span><b>'+db.executiveDocs.length+'</b></div><div class="stat"><span>Подписано / передано</span><b>'+signed+'</b></div></div>'+
 form("executive",select("projectId","Объект",projectOpts(d.projectId))+field("system","Сеть / раздел (К1, К2, В1 и др.)","text",d.system)+field("segment","Участок / оси / колодцы","text",d.segment)+select("type","Вид документа",choices(["АОСР","Акт освидетельствования ответственных конструкций","Исполнительная схема","Протокол испытаний","Акт приёмки","Паспорт продукции","Сертификат продукции","Исполнительная схема подписанная","КС-2 подписанная","КС-3 подписанная","Журнал работ","Прочее"],d.type||"АОСР"))+field("name","Наименование","text",d.name,"required")+field("number","Номер","text",d.number)+select("supplyId","Поставка / материал (при наличии)",opts(db.supply,x=>x.id,x=>projectName(x.projectId)+" · "+x.name,d.supplyId,"Не привязана"))+select("responsible","Ответственный",employeeOpts(d.responsible))+field("deadline","Срок подготовки","date",d.deadline)+select("status","Статус",choices(["Не начато","Готовится","На согласовании","На подписании","Подписано","Передано"],d.status||"Не начато"))+area("notes","Замечания / ссылка на документ",d.notes),d.id)+
 (db.executiveDocs.map(d=>item(d.name,textline("Объект",projectName(d.projectId))+textline("Сеть / участок",(d.system||"—")+" / "+(d.segment||"—"))+textline("Вид / номер",d.type+" / "+(d.number||"—"))+textline("Ответственный",employeeName(d.responsible))+textline("Срок",d.deadline||"—")+textline("Замечания",d.notes||"—")+textline("Поставка",db.supply.find(x=>x.id===d.supplyId)?.name||"—")+(d.attachments||[]).map(a=>'<div class="line"><p>'+esc(a.name)+' · '+fmt(a.size/1024,0)+' КБ</p><div class="actions">'+action("Открыть","openAttachment",d.id+"|"+a.id)+action("Сохранить","exportAttachment",d.id+"|"+a.id)+'</div></div>').join(""),action("Редактировать","editExecutive",d.id)+action("Прикрепить файл","attachExecutive",d.id),pill(d.status,d.status==="Подписано"||d.status==="Передано"?"good":d.deadline&&d.deadline<today()?"bad":""))).join("")||noRows("Добавьте исполнительные документы по объекту."))+'<button data-op="exportExecutive" data-id="">Выгрузить реестр CSV</button>';
}
const DOC_TYPES=["Проектная документация","Рабочая документация","Ведомость объёмов работ","Ведомость договорной цены","Исполнительная документация","Геодезическая схема","График производства","ППР / технологическая карта","Переписка","Прочее"];
function renderDocs(){
 const d=db.documents.find(d=>d.id===editing.docs)||{};
 $("docs").innerHTML=projectHeader("Проекты и ведомости","Реестр документации: вид, редакция, статус, шифр и ответственный. Прикрепление файлов и общий доступ будут подключены к серверному хранилищу.")+
 form("document",select("projectId","Объект",projectOpts(d.projectId))+select("type","Вид документа",choices(DOC_TYPES,d.type||DOC_TYPES[0]))+field("name","Название","text",d.name,"required")+field("code","Шифр / номер","text",d.code)+field("revision","Редакция / изменение","text",d.revision)+field("date","Дата","date",d.date||today())+select("responsible","Ответственный",employeeOpts(d.responsible))+select("status","Статус",choices(["В работе","На согласовании","Согласовано","Выдано в производство","Архив"],d.status||"В работе"))+area("notes","Примечание / расположение файла",d.notes),d.id)+
 (db.documents.map(d=>item(d.name,textline("Объект",projectName(d.projectId))+textline("Вид",d.type)+textline("Шифр / ред.",(d.code||"—")+" / "+(d.revision||"—"))+textline("Ответственный",employeeName(d.responsible))+textline("Примечание",d.notes||"—"),action("Редактировать","editDocument",d.id),pill(d.status))).join("")||noRows("Документация ещё не внесена."));
}
const SECRETARY_TYPES=["Поручение","Напоминание","Запрос отчёта","Запрос объяснений"];
function runSecretaryRules(){
 const d=today(); let generated=0;
 for(const rule of db.secretaryRules){
 if(!rule.enabled||!employee(rule.employeeId)||employee(rule.employeeId).active===false)continue;
 if(rule.frequency==="Еженедельно"&&new Date().getDay()!==Number(rule.weekday))continue;
 if(!db.secretaryTasks.some(t=>t.ruleId===rule.id&&t.occurrence===d)){
 db.secretaryTasks.unshift({id:uid(),ruleId:rule.id,occurrence:d,type:rule.type,title:rule.title,employeeId:rule.employeeId,projectId:rule.projectId,due:d+"T"+rule.time,status:"Ожидает",response:"",createdAt:dateNow()});generated++;
 }
 }
 if(generated)persist();return generated;
}
function renderSecretary(){
 runSecretaryRules();
 const d=db.secretaryTasks.find(x=>x.id===editing.secretary)||{},r=db.secretaryRules.find(x=>x.id===editing.secretaryRule)||{};
 $("secretary").innerHTML=projectHeader("Секретарь главного инженера","Поручения, запросы и контроль сроков.")+
 '<div class="enterprise-note">Локальный прототип. Правила формируют задачи при открытии приложения, без фоновой доставки на другие телефоны. ИИ, серверные уведомления и персональные кабинеты пока не подключены.</div>'+
 '<div class="cards"><div class="stat"><span>В работе</span><b>'+db.secretaryTasks.filter(t=>t.status!=="Закрыто").length+'</b></div><div class="stat"><span>Просрочено</span><b>'+db.secretaryTasks.filter(t=>t.status!=="Закрыто"&&t.due&&new Date(t.due)<new Date()).length+'</b></div></div>'+
 '<div class="panel"><h3>Новое поручение / запрос</h3>'+form("secretary",select("type","Тип",choices(SECRETARY_TYPES,d.type||"Поручение"))+field("title","Что требуется","text",d.title,"required")+select("employeeId","Исполнитель",employeeOpts(d.employeeId))+select("projectId","Объект (необязательно)",projectOpts(d.projectId))+field("due","Срок","datetime-local",d.due,"required")+select("status","Статус",choices(["Ожидает","В работе","Ответ получен","Закрыто"],d.status||"Ожидает"))+area("response","Ответ / объяснение / результат",d.response),d.id)+'</div>'+
 (db.secretaryTasks.map(t=>item(t.type+" · "+t.title,textline("Исполнитель",employeeName(t.employeeId))+textline("Объект",projectName(t.projectId))+textline("Срок",(t.due||"").replace("T"," "))+textline("Ответ",t.response||"—"),action("Открыть","editSecretary",t.id),pill(t.status,t.status==="Закрыто"?"good":t.due&&new Date(t.due)<new Date()?"bad":""))).join("")||noRows("Поручений пока нет."))+
 '<div class="panel"><h3>Повторяющиеся правила</h3>'+form("secretaryRule",select("type","Тип",choices(SECRETARY_TYPES,r.type||"Запрос отчёта"))+field("title","Что требовать","text",r.title,"required")+select("employeeId","Исполнитель",employeeOpts(r.employeeId))+select("projectId","Объект (необязательно)",projectOpts(r.projectId))+select("frequency","Повтор",choices(["Ежедневно","Еженедельно"],r.frequency||"Ежедневно"))+field("weekday","День недели (0 — воскресенье)","number",r.weekday??1,'min="0" max="6" step="1"')+field("time","Срок исполнения","time",r.time||"17:00","required"),r.id)+db.secretaryRules.map(r=>item(r.title,textline("Исполнитель",employeeName(r.employeeId))+textline("Повтор",r.frequency+" · "+r.time),action("Изменить","editSecretaryRule",r.id)+action(r.enabled?"Остановить":"Включить","toggleRule",r.id),pill(r.enabled?"Активно":"Отключено"))).join("")+'<button data-op="exportSecretary" data-id="">Выгрузить поручения CSV</button></div>';
}

const renderers={itr:renderITR,docs:renderDocs,executive:renderExecutive,secretary:renderSecretary,home:renderHome,projects:renderProjects,history:renderHistory,staff:renderStaff,equipment:renderEquipment,inventory:renderInventory,supply:renderSupply,schedule:renderSchedule,journal:renderJournal};
function rerender(tab){if(renderers[tab])renderers[tab]();if(tab==="plan")renderPlan()}
const oldTab=changeTab;
changeTab=function(tab){oldTab(tab);rerender(tab)};
function currentTab(){return document.querySelector(".view:not(.hide)")?.id||"home"}
function upsert(list,obj){let idx=list.findIndex(x=>x.id===obj.id);if(idx<0)list.unshift(obj);else list[idx]=obj}
function needProject(id){if(!project(id))throw Error("Выберите объект.")}
function commitData(tab){persist();editing[tab]=null;rerender(tab)}
document.addEventListener("submit",e=>{
 let f=e.target;if(!f.matches("[data-form]"))return;e.preventDefault();
 let x=new FormData(f),id=f.dataset.id||uid(),kind=f.dataset.form;
 try{
 switch(kind){
 case "project":if(!val(x,"name"))throw Error("Введите название объекта.");upsert(db.projects,{...(project(id)||{}),id,name:val(x,"name"),contract:val(x,"contract"),deadline:val(x,"deadline"),status:val(x,"status"),notes:val(x,"notes"),works:project(id)?.works||[]});commitData("projects");break;
 case "projectWork":{let p=project(id),workId=+val(x,"workId"),qty=num(x,"qty");if(!p||!R(workId)||qty===null)throw Error("Выберите позицию и объём.");p.works=p.works.filter(w=>w.workId!==workId);p.works.push({workId,qty});commitData("projects");break;}
 case "employee":{let old=employee(id);if(!val(x,"name")||!val(x,"position"))throw Error("Заполните ФИО и должность.");upsert(db.employees,{...old,id,name:val(x,"name"),position:val(x,"position"),brigade:val(x,"brigade"),grade:val(x,"grade")==="Не назначен"?null:val(x,"grade"),skills:val(x,"skills").split(",").map(x=>x.trim()).filter(Boolean),active:old?.active??true});commitData("staff");break;}
 case "equipment":{let old=db.equipment.find(m=>m.id===id);let reg=val(x,"registration");if(!val(x,"name"))throw Error("Введите наименование.");upsert(db.equipment,{...old,id,name:val(x,"name"),registration:reg,operatorId:val(x,"operatorId"),projectId:val(x,"projectId"),hourlyRate:num(x,"hourlyRate"),status:val(x,"status"),needsRegistrationCheck:db.equipment.some(m=>m.id!==id&&reg&&m.registration===reg)});commitData("equipment");break;}
 case "toolType":if(!val(x,"name")||!val(x,"category"))throw Error("Заполните тип и группу.");upsert(db.toolTypes,{id,name:val(x,"name"),category:val(x,"category")});commitData("inventory");break;
 case "tool":{let old=db.tools.find(t=>t.id===id),status=val(x,"status"),person=val(x,"responsibleEmployeeId"),inv=val(x,"inventoryNumber"),type=val(x,"toolTypeId");if(!toolType(type)||!inv)throw Error("Выберите тип и инвентарный номер.");if(db.tools.some(t=>t.id!==id&&String(t.inventoryNumber).toLowerCase()===inv.toLowerCase()))throw Error("Инвентарный номер уже используется.");if(status==="Выдан"&&(!employee(person)||employee(person).active===false))throw Error("Выдача невозможна без действующего ответственного.");if(status==="Выдан")needProject(val(x,"projectId"));let t={...old,id,toolTypeId:type,inventoryNumber:inv,brandModel:val(x,"brandModel"),serialNumber:val(x,"serialNumber"),projectId:val(x,"projectId"),responsibleEmployeeId:person,status,condition:val(x,"condition"),lastInventoryAt:val(x,"lastInventoryAt"),notes:val(x,"notes"),history:[...(old?.history||[])]};if(!old||["status","responsibleEmployeeId","projectId","condition"].some(k=>old[k]!==t[k]))t.history.push({at:dateNow(),from:old?{status:old.status,responsibleEmployeeId:old.responsibleEmployeeId,projectId:old.projectId}:null,to:{status,responsibleEmployeeId:person,projectId:t.projectId,condition:t.condition}});upsert(db.tools,t);commitData("inventory");break;}
 case "supply":needProject(val(x,"projectId"));if(!(num(x,"qty")>0)||!val(x,"name")||!val(x,"unit"))throw Error("Укажите материал, количество и единицу.");upsert(db.supply,{id,projectId:val(x,"projectId"),name:val(x,"name"),qty:num(x,"qty"),unit:val(x,"unit"),deadline:val(x,"deadline"),status:val(x,"status"),notes:val(x,"notes")});commitData("supply");break;
 case "schedule":needProject(val(x,"projectId"));if(!val(x,"name")||!val(x,"start")||!val(x,"end")||val(x,"end")<val(x,"start"))throw Error("Проверьте название и даты.");upsert(db.schedule,{id,projectId:val(x,"projectId"),name:val(x,"name"),start:val(x,"start"),end:val(x,"end"),responsible:val(x,"responsible"),status:val(x,"status"),notes:val(x,"notes")});commitData("schedule");break;
 case "executive":needProject(val(x,"projectId"));if(!val(x,"name"))throw Error("Укажите название документа.");upsert(db.executiveDocs,{...(db.executiveDocs.find(d=>d.id===id)||{}),id,projectId:val(x,"projectId"),supplyId:val(x,"supplyId"),system:val(x,"system"),segment:val(x,"segment"),type:val(x,"type"),name:val(x,"name"),number:val(x,"number"),responsible:val(x,"responsible"),deadline:val(x,"deadline"),status:val(x,"status"),notes:val(x,"notes")});commitData("executive");break;
 case "document":needProject(val(x,"projectId"));if(!val(x,"name"))throw Error("Укажите название документа.");upsert(db.documents,{id,projectId:val(x,"projectId"),type:val(x,"type"),name:val(x,"name"),code:val(x,"code"),revision:val(x,"revision"),date:val(x,"date"),responsible:val(x,"responsible"),status:val(x,"status"),notes:val(x,"notes")});commitData("docs");break;
 case "secretary":{let emp=employee(val(x,"employeeId"));if(!emp||emp.active===false||!val(x,"title")||!val(x,"due"))throw Error("Укажите действующего исполнителя, поручение и срок.");let old=db.secretaryTasks.find(t=>t.id===id);upsert(db.secretaryTasks,{...old,id,type:val(x,"type"),title:val(x,"title"),employeeId:emp.id,projectId:val(x,"projectId"),due:val(x,"due"),status:val(x,"status"),response:val(x,"response"),createdAt:old?.createdAt||dateNow()});commitData("secretary");break;}
 case "secretaryRule":{let emp=employee(val(x,"employeeId"));if(!emp||emp.active===false||!val(x,"title")||!val(x,"time"))throw Error("Укажите действующего исполнителя, задачу и срок.");let old=db.secretaryRules.find(t=>t.id===id);upsert(db.secretaryRules,{id,type:val(x,"type"),title:val(x,"title"),employeeId:emp.id,projectId:val(x,"projectId"),frequency:val(x,"frequency"),weekday:Number(val(x,"weekday")),time:val(x,"time"),enabled:old?.enabled??true});editing.secretaryRule=null;commitData("secretary");break;}
 case "journal":needProject(val(x,"projectId"));if(!val(x,"text")||!val(x,"date"))throw Error("Введите запись и дату.");db.journal.unshift({id,projectId:val(x,"projectId"),date:val(x,"date"),authorId:val(x,"authorId"),text:val(x,"text"),createdAt:dateNow()});commitData("journal");break;
 }
 }catch(err){alert(err.message)}
});
document.addEventListener("click",e=>{
 let b=e.target.closest("[data-op]");if(!b)return;let op=b.dataset.op,id=b.dataset.id;
 if(op==="navigate"){changeTab(id);return}
 const edits={editProject:"projects",projectWorks:"projects",editEmployee:"staff",editEquipment:"equipment",editTool:"inventory",editSupply:"supply",editSchedule:"schedule",editDocument:"docs",editExecutive:"executive",editSecretary:"secretary",editSecretaryRule:"secretary"};
 if(edits[op]){editing[op==="projectWorks"?"projectWorks":op==="editSecretaryRule"?"secretaryRule":edits[op]]=id;rerender(edits[op]);window.scrollTo(0,0);return}
 if(op==="switchProject"){switchProject(id);changeTab("plan")}
 if(op==="toggleEmployee"){let emp=employee(id);if(emp.accessRole==="enterprise_admin"){alert("Нельзя архивировать единственного администратора.");return}if(emp.active!==false&&db.tools.some(t=>t.status==="Выдан"&&t.responsibleEmployeeId===id)){alert("Сначала передайте закреплённый инструмент другому сотруднику.");return}if(confirm("Изменить статус сотрудника? История сохранится.")){emp.active=emp.active===false;persist();renderStaff()}}
 if(op==="toolHistory"){let t=db.tools.find(t=>t.id===id);alert((t.history||[]).map(h=>new Date(h.at).toLocaleString("ru-RU")+" · "+h.to.status+" · "+employeeName(h.to.responsibleEmployeeId)+" · "+projectName(h.to.projectId)).join("\n")||"История пуста")}
 if(op==="attachExecutive"){if(window.AndroidApp&&AndroidApp.pickAttachment)AndroidApp.pickAttachment(id);else alert("Прикрепление файлов доступно в Android-приложении.");return}
 if(op==="openAttachment"||op==="exportAttachment"){const [docId,fileId]=id.split("|");const a=db.executiveDocs.find(d=>d.id===docId)?.attachments?.find(a=>a.id===fileId);if(!a)return;if(!window.AndroidApp){alert("Файл открывается только в Android.");return}if(op==="openAttachment")AndroidApp.openAttachment(a.id,a.name,a.mime);else AndroidApp.exportAttachment(a.id,a.name,a.mime);return}
 if(op==="toggleRule"){let rule=db.secretaryRules.find(r=>r.id===id);if(rule){rule.enabled=!rule.enabled;persist();renderSecretary()}}
 if(op==="exportExecutive")csv([["Объект","Сеть/раздел","Участок","Тип","Наименование","Номер","Ответственный","Срок","Статус","Замечания"],...db.executiveDocs.map(d=>[projectName(d.projectId),d.system,d.segment,d.type,d.name,d.number,employeeName(d.responsible),d.deadline,d.status,d.notes])],"Реестр_исполнительной.csv");
 if(op==="exportSecretary")csv([["Тип","Поручение","Исполнитель","Объект","Срок","Статус","Ответ"],...db.secretaryTasks.map(t=>[t.type,t.title,employeeName(t.employeeId),projectName(t.projectId),t.due,t.status,t.response])],"Поручения_секретаря.csv");
 if(op==="exportHistory")csv([["Дата","Объект","Прораб","Плановый лимит","Фактический лимит","Плановые затраты","Фактические затраты","Резерв"],...db.shifts.filter(s=>!editing.historyFilter||s.projectId===editing.historyFilter).map(s=>[s.date,projectName(s.projectId),s.foreman,s.plannedBudget,s.actualBudget,s.plannedCost,s.actualCost??"",s.actualCost==null?"":s.actualBudget-s.actualCost])],"История_смен.csv");
});
$("projectSelect").onchange=e=>switchProject(e.target.value);
$("beginActual").onclick=()=>{if(!db.activeProject){alert("Выберите объект.");return}if(!state.works.length){alert("Добавьте работы.");return}renderActual()};
$("closeShift").onclick=closeShift;
$("enterpriseImportButton").onclick=()=>$("enterpriseImport").click();
$("enterpriseImport").onchange=async e=>{try{
 const file=e.target.files[0];if(!file)return;if(file.size>5000000)throw Error("Файл слишком большой.");
 const x=JSON.parse(await file.text());
 if(x.schemaVersion!==1||!Array.isArray(x.employees)||!Array.isArray(x.equipment)||!Array.isArray(x.toolTypes))throw Error("Некорректный справочник предприятия.");
 if(!confirm("Добавить или обновить сотрудников, технику и типы инструмента по идентификаторам?"))return;
 for(let k of ["employees","equipment","toolTypes"]){if(x[k].some(v=>!v||typeof v.id!=="string"||typeof v.name!=="string"))throw Error("Некорректная запись: "+k)}
 for(let k of ["employees","equipment","toolTypes"])for(let v of x[k]){
 let old=db[k].find(r=>r.id===v.id);
 // Import only known data fields, retaining inventory/activity edits on repeated imports.
 if(k==="employees")v={id:v.id,name:v.name,position:String(v.position||""),brigade:old?.brigade??v.brigade,grade:old?.grade??v.grade,active:old?.active??v.active,skills:old?.skills||[],accessRole:v.accessRole||null};
 if(k==="equipment")v={id:v.id,name:v.name,registration:String(v.registration||""),operatorId:old?.operatorId??v.operatorId,hourlyRate:old?.hourlyRate??v.hourlyRate,status:old?.status??v.status,projectId:old?.projectId||"",needsRegistrationCheck:!!v.needsRegistrationCheck};
 if(k==="toolTypes")v={id:v.id,name:v.name,category:String(v.category||"")};
 upsert(db[k],v);
 }
 db.accessPolicy=x.accessPolicy||db.accessPolicy;
 if(persist())alert("Справочник импортирован: "+db.employees.length+" сотрудников, "+db.equipment.length+" машин, "+db.toolTypes.length+" типов инструмента.");
 }catch(err){alert("Импорт не выполнен: "+err.message)}finally{e.target.value=""}};
$("enterpriseBackup").onclick=()=>download("РДСБ_резервная_копия.json",JSON.stringify({format:"rdsb-backup-v2",db,config,state},null,2),"application/json");
$("enterpriseRestoreButton").onclick=()=>$("enterpriseRestore").click();
$("enterpriseRestore").onchange=async e=>{try{let file=e.target.files[0];if(!file)return;if(file.size>20000000)throw Error("Файл слишком большой.");let x=JSON.parse(await file.text());if(x.format!=="rdsb-backup-v2")throw Error("Неверный формат");let next=validateDB(x.db);if(!confirm("Заменить локальную базу резервной копией?"))return;
 if(x.config){applyConfig(x.config);localStorage.setItem(CONFIG_KEY,JSON.stringify(config));}db=next;state=sanitize(x.state);syncInputs();renderAll();showConfigStatus();baseSave();if(persist()){alert("База восстановлена.");changeTab("home")}
 }catch(err){alert("Ошибка восстановления: "+err.message)}finally{e.target.value=""}};
if(db.activeProject&&db.drafts[db.activeProject]){state=sanitize(db.drafts[db.activeProject]);syncInputs();renderAll();}
window.rdsbAttachmentAdded=function(docId,a){const d=db.executiveDocs.find(d=>d.id===docId);if(!d||!a||!a.id||!a.name)return;d.attachments=[...(d.attachments||[]),a];persist();if(currentTab()==="executive")renderExecutive()};
 runSecretaryRules();changeTab("home");
})();
