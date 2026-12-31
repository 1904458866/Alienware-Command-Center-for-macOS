let sections, tabs, presetKinds, settings;
function appLabels(){
    sections = {
        home:["home",tr("主页"),"ALIENWARE"], performance:["performance",tr("鼠标测试"),"PERFORMANCE"],
        fx:["fx",tr("外设与灯光"),"ALIENFX™"], library:["library",tr("预设库"),"PRESETS"],
        battery:["battery",tr("电池记录"),"BATTERY"], options:["gear",tr("偏好设置"),"SETTINGS"], about:["help",tr("使用帮助"),"SUPPORT"]
    };
    tabs = {light:["light",tr("灯光")],keys:["key",tr("按键绑定")],settings:["tune",tr("设置")]};
    presetKinds={light:tr("灯光"),dpi:"DPI",sensor:tr("控制"),macro:tr("宏")};
    settings={sensor:tr("控制"),dpi:"DPI",calibration:tr("校准"),battery:tr("电池"),info:tr("设备")};
}
appLabels();

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const send = message => window.webkit.messageHandlers.aw.postMessage(message);
const native = (command, args={}) => send({native:command,...args});
const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const icon = name => `<svg class="i" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
const disabled = flag => flag ? " disabled" : "";
const selected = flag => flag ? " selected" : "";
const checked = flag => flag ? " checked" : "";
const active = flag => flag ? " active" : "";
const html = (selector,value) => $(selector).innerHTML=value;
const text = (selector,value) => $(selector).textContent=value;
const field = (title,body,cls="") => `<fieldset class="${cls}"><legend>${title}</legend>${body}</fieldset>`;
const action = (key,label,symbol="",cls="",off=false) => `<button class="${cls}" data-action="${key}"${disabled(off)}>${symbol?icon(symbol):""}${label}</button>`;
const tool = (key,label,symbol,off=false) => `<button class="tool" aria-label="${label}" title="${label}" data-action="${key}"${disabled(off)}>${icon(symbol)}</button>`;
const select = (id,label,items,v,off=false) => `<label class="select"><select id="${id}" aria-label="${label}"${disabled(off)}>${items.map(([value,name,blocked])=>`<option value="${value}"${selected(value===v)}${disabled(blocked)}>${esc(name)}</option>`).join("")}</select>${icon("down")}</label>`;
const numeric = (id,label,v,min,max,step=1) => `<input type="number" required id="${id}" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${v}">`;
const check = (id,label,value) => `<label class="check"><input type="checkbox" id="${id}"${checked(value)}>${label}</label>`;
const details = rows => `<dl>${rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v??"—")}</dd></div>`).join("")}</dl>`;
const note = (value,err=false) => `<p class="note${err?" warning":""}">${esc(value)}</p>`;
const pages=[];
const prefs={favorites:Array(12).fill(null),recent:[],presets:[],history:[],track:true,motion:true,hud:true,theme:"dark"};
const ui={page:"fx",tab:"light",setting:"dpi",view:"top",zone:1,color:0,button:4,slot:1,repeat:0,bank:"favorites",hours:24,test:"buttons",seconds:10};
const handlers={};
const inputs={};
const changes={};
let device={status:"reading",errors:{},slots:[]};
let systemState,choices=[],hid={},reports={},lights,dpi,sensor,power,binding,macro;
let pending=null,busy=false,toastTimer,dialogAction,priorFocus;
const online = ()=>device.status==="online";
const wireless = ()=>!!model && device.endpoint.pid===model.receiver;
const bluetooth = ()=>device.status==="bluetooth";
const art=new Map();
const lightValues=()=>device.lighting?.slice(model.zones.length===1?0:1);
const dpiValues=()=>({active:device.info.active,dpi:device.info.dpi.slice(),...(device.info.rates?{rates:device.info.rates.slice()}:{})});
const sensorValues=()=>({rate:isPro(model)?null:device.info.rate,lod:hasCalibration()?device.info.lod:null});
const powerValues=()=>({endurance:device.info.endurance,motion:device.info.motion});

function labelProduct(){
    text("#modelName",modelName());
    if (!model) $("#deviceArt").setAttribute("aria-label",tr("未连接鼠标"));
    for (const title of $$("#deviceArt [data-zone] title")) title.textContent=zoneNames[+title.parentElement.dataset.zone];
}

function updateSummary(){
    html("#devicePicker",choices.length>1?select("deviceId",tr("切换鼠标"),choices,device.endpoint?.pid):"");
    const summary=[modelName(),statusLabel()];
    if (device.battery) summary.push(device.battery.level+"%"+(device.battery.charging?tr(" 充电中"):""));
    if (device.info) summary.push(activeDpi(device.info)+" DPI");
    native("summary",{title:summary.join("  ·  ")});
}

function updateLanguage(system){
    const changed=!systemState || systemState.language!==system.language || english!==system.english;
    systemState=system;
    if (!changed) return false;
    english=system.english;
    document.documentElement.lang=english?"en":"zh-CN";
    modelLabels();
    appLabels();
    testingLabels();
    selectModel(device.endpoint?.model);
    labelProduct();
    updateSummary();
    $("#rail").setAttribute("aria-label",tr("功能导航"));
    $(".brand").setAttribute("aria-label",tr("主页"));
    $(".device-icon").title=tr("设备信息");
    $(".device-icon").setAttribute("aria-label",tr("查看设备信息"));
    $("#stage").setAttribute("aria-label",tr("鼠标预览"));
    $("#tabs").setAttribute("aria-label",tr("外设设置"));
    $("#quickDpi").title=tr("打开 DPI 设置");
    $("#toast").hidden=true;
    return true;
}

function updateProduct() {
    const product=$("#product");
    const svg=art.get(modelName())?.querySelector("svg");
    if (svg) product.replaceChildren(svg.cloneNode(true));
    else html("#product",`<svg id="deviceArt" class="placeholder" aria-label="${tr("未连接鼠标")}"><use href="#icon-mouse"/></svg>`);
    labelProduct();
    ui.button=4;
    ui.zone=1;
    ui.slot=1;
    measure=newTest(ui.seconds);
    pages.length=0;
}

function exportInterfaceState(){
    if (busy || macro?.parsing || !$("#modal").hidden || measure.running || dragOrigin || draggedFn!==null) return null;
    const root=ui.page==="fx"?"#editor":"#page";
    const fields=$$(root+" input[id],"+root+" textarea[id]").filter(el=>!el.validity.valid ||
        el===document.activeElement&&el.matches('textarea,input:not([type=checkbox]):not([type=range])')).map(el=>({
        id:el.id,value:el.value,checked:el.checked,validation:el.validity.customError?el.validationMessage:""
    }));
    return copy({device,hid,reports,models,choices,ui,pages,lights,dpi,sensor,power,binding,macro,undo,redo,measure,heldHue,fields,
        dirty:hasSettingsDraft(),presetIndex:prefs.presets.indexOf(ui.preset),
        scroll:[$("#panel").scrollTop,$("#page").scrollTop],
        expanded:$$("#panel .raw").map(el=>el.open),
        focus:document.activeElement.id,
        selection:[document.activeElement.selectionStart,document.activeElement.selectionEnd]
    });
}

function restoreInterfaceState(snapshot,state){
    ({device,hid,reports,models,choices}=snapshot);
    selectModel(device.endpoint?.model);
    updateProduct();
    Object.assign(ui,snapshot.ui);
    pages.push(...snapshot.pages);
    ({lights,dpi,sensor,power,binding,macro,undo,redo,measure,heldHue}=snapshot);
    if (snapshot.presetIndex>=0) ui.preset=prefs.presets[snapshot.presetIndex];
    if (state && state.data.session!==device.session) {handleState(state);return;}
    if (state) handleState({...state,cause:"resume"});
    else updateSummary();
    render();
    for (const field of snapshot.fields) {
        const el=document.getElementById(field.id);
        if (!el) continue;
        el.value=field.value;
        if (field.checked!==undefined) el.checked=field.checked;
        el.setCustomValidity(field.validation);
    }
    if ($("#panel :invalid")) {
        const save=$('#footer [data-action="save"]');
        if (save) save.disabled=true;
        const temporary=$('[data-action="temporaryDpi"]');
        if (temporary) temporary.disabled=true;
        if ($("#dpiHint")) $("#dpiHint").hidden=false;
    }
    $$("#panel .raw").forEach((el,i)=>el.open=snapshot.expanded[i]);
    $("#panel").scrollTop=snapshot.scroll[0];
    $("#page").scrollTop=snapshot.scroll[1];
    const focus=document.getElementById(snapshot.focus);
    if (focus) {
        focus.focus({preventScroll:true});
        if (snapshot.selection[0]!==null) focus.setSelectionRange(...snapshot.selection);
    }
}

const current = ()=>ui.tab==="settings" ? ui.setting : ui.tab;
const writable = ()=>online()&&!busy;
const store = ()=>native("store",{value:JSON.stringify(prefs)});

function toast(value,error=false) {
    clearTimeout(toastTimer);
    const box=$("#toast");
    box.hidden=false;
    box.className=error?"error":"";
    box.textContent=value;
    toastTimer=setTimeout(()=>box.hidden=true,error?7800:3200);
}

function modal(title,content,confirm="",callback) {
    priorFocus=document.activeElement;
    const body=$("#modal section");
    body.innerHTML=`<h2 id="dialogTitle">${esc(title)}</h2><div class="dialog-body scroll">${content}</div><div class="actions">
        ${action("dismiss",confirm?tr("取消"):tr("关闭对话框"),"close")}${confirm?action("confirm",confirm,"check","primary"):""}</div>`;
    $("#modal").hidden=false;
    syncToolbar();
    dialogAction=callback;
    (body.querySelector("input,textarea")||body.querySelector("button")).focus();
}

function closeDialog(){
    $("#modal").hidden=true;
    syncToolbar();
    $("#modal section").replaceChildren();
    dialogAction=null;
    if (priorFocus?.isConnected) priorFocus.focus();
}

function go(page,tab,setting,remember=true) {
    if (remember && (page!==ui.page || tab&&tab!==ui.tab || setting&&setting!==ui.setting)) {
        pages.push([ui.page,ui.tab,ui.setting]);
        if (pages.length>30) pages.shift();
    }
    if (ui.page==="performance" && page!=="performance" && measure.running) native("stop");
    closeEffects();
    ui.page=page;
    if (tab) ui.tab=tab;
    if (setting) ui.setting=setting;
    render();
}

function previous(){
    const last=pages.pop();
    if (last) go(...last,false);
    else if (ui.page!=="home") go("home",undefined,undefined,false);
}

function syncToolbar(){
    const [,label,title]=sections[ui.page];
    if ($("#deviceId")) $("#deviceId").disabled=busy;
    native("toolbar",{title,label:ui.page==="fx"?tabs[ui.tab][1]:label,theme:prefs.theme,
        locked:busy||!$("#modal").hidden,back:pages.length>0||ui.page!=="home",
        view:ui.view,showViews:!!model&&ui.page==="fx"&&ui.tab!=="keys"});
}

function toolbarAction(action){
    if (busy||!$("#modal").hidden) return;
    switch(action){
        case "back":previous();break;
        case "refresh":refresh();break;
        case "info":handlers.info();break;
        case "test":go("performance");break;
        case "fx":go("fx");break;
        case "options":go("options");break;
        case "about":go("about");break;
        case "top":case "preview":ui.view=action;updatePreview();break;
    }
}

function render(){
    if (ui.page==="battery" && model && !hasBattery()) ui.page="fx";
    if (model && ui.tab==="light" && !hasLighting()) ui.tab="settings";
    if ((ui.setting==="calibration"&&!hasCalibration()) || (ui.setting==="battery"&&!hasBattery())) ui.setting="dpi";
    const page=ui.page;
    if (page==="fx") {
        restoreProduct();
        $("#page").replaceChildren();
    }
    document.body.dataset.page=page;
    document.body.dataset.tab=ui.tab;
    document.body.dataset.theme=prefs.theme;
    document.body.classList.toggle("offline",!online());
    syncToolbar();
    $("#editor").hidden=page!=="fx";
    $("#page").hidden=page==="fx";
    html("#navigation",Object.entries(sections).filter(([id])=>id!=="battery"||!model||hasBattery()).map(([id,[symbol,name]])=>
        `${id==="options"?'<div class="spacer"></div>':""}<button data-page="${id}" class="${active(page===id)}" aria-current="${page===id?"page":"false"}" title="${name}" aria-label="${name}">${icon(symbol)}</button>`).join(""));
    if (page!=="fx") {
        renderPage();
        $("#page").scrollTop=0;
        updatePreview();
        return;
    }
    html("#tabs",Object.entries(tabs).filter(([id])=>id!=="light"||!model||hasLighting()).map(([id,[symbol,name]])=>
        `<button data-tab="${id}" role="tab" aria-selected="${id===ui.tab}" class="${active(id===ui.tab)}">${icon(symbol)}${name}</button>`).join(""));
    updateStatus();
    renderPanel();
    $("#panel").scrollTop=0;
}

function statusLabel(){
    switch(device.status){
        case "bluetooth":return tr("蓝牙 · 仅输入测试");
        case "online":return wireless()?tr("2.4 GHz 无线"):tr("USB 有线");
        case "reading":return tr("正在读取鼠标…");
        case "sleep":return tr("接收器已连接 · 鼠标休眠或离线");
        case "disconnected":return tr("未检测到设备");
        case "error":return tr("设备通信失败");
    }
}

function batterySummary(){
    if (!online()) return esc(statusLabel());
    if (!hasBattery()) return icon("usb")+"USB";
    const b=device.battery;
    const connection=wireless()?"2.4 GHz":"USB";
    if (!b) return connection+tr(" · 电量暂不可用");
    const tier=[3,10,40,60,80,90,99,100].findIndex(limit=>b.level<=limit);
    const symbol=b.charging?"cell8":tier===7?"battery":"cell"+tier;
    return `<span>${connection}</span><i></i><span>${b.level}%</span>${icon(symbol)}`;
}

function updateStatus() {
    text("#linkText",statusLabel());
    html("#batteryLink",batterySummary());
    $("#batteryLink").dataset.page=hasBattery()?"battery":"fx";
    $("#batteryLink").disabled=!hasBattery();
    $("#batteryLink").classList.toggle("low",!!device.battery?.critical);
    $("#batteryLink").title=device.battery?(device.battery.charging?tr("充电中"):tr("未充电"))+tr(" · 查看电量记录"):tr("查看连接和电池状态");
    text("#quickDpi",device.info?dpiLabel(device.info):"");
    updateView();
}

function renderPanel(){
    html("#stageAction","");
    html("#stageBottom","");
    const scroll=$("#panel").scrollTop;
    const expanded=$$("#panel .raw").map(el=>el.open);
    if (!online()) {
        const description={
            reading:tr("正在读取控制接口和板载配置。"),
            bluetooth:tr("蓝牙模式可以测试按键、滚轮、轨迹和回报率。请使用 USB 线或 2.4 GHz 接收器调整板载设置。"),
            disconnected:tr("请用 USB 线直连鼠标，或插入 2.4 GHz 接收器并打开鼠标电源。"),
            sleep:tr("请移动鼠标或检查电源。无线连接恢复后会自动读取设置。"),
            error:errorText(device.errors.connection)
        }[device.status];
        html("#panel",`<div class="empty">${icon("mouse")}<h2>${statusLabel()}</h2>${note(description)}
            ${bluetooth()?action("testRate",tr("打开鼠标测试"),"performance","outlined"):action("refresh",tr("重新读取"),"refresh","outlined",busy)}</div>`);
        html("#footer","");
    } else if (ui.tab==="light") renderLighting();
    else if (ui.tab==="keys") renderKeys();
    else renderSettings();
    $$("#panel .raw").forEach((el,i)=>el.open=!!expanded[i]);
    $("#panel").scrollTop=scroll;
    if (!online() || ui.tab!=="light" || !lights) updatePreview();
}

function unavailable(key) {
    return `<div class="empty">${note(errorText(device.errors[key])||tr("当前连接没有提供这项数据"),true)}${action("refresh",tr("重新读取"),"refresh","outlined",busy)}</div>`;
}

function renderFooter(label,allow,extra="") {
    html("#footer",`${extra}<span class="spacer"></span>${action("cancel",tr("取消"),"close","",busy)}
        ${action("save",pending?tr("正在核对…"):label,"check","primary",!writable()||!allow)}`);
}

function setDrafts(){
    lights=device.lighting ? copy(lightValues()) : null;
    dpi=device.info ? dpiValues() : null;
    sensor=device.info ? sensorValues() : null;
    power=device.info ? powerValues() : null;
    resetLighting();
    resetButton();
    resetMacro();
    ui.preset=null;
}

function hasSettingsDraft(){
    if (!online()) return false;
    return dirtyLight() || dirtyDpi() || dirtySensor() || dirtyPower() || dirtyKey();
}

function refresh(pid){
    if (busy) return;
    const perform=()=>{
        busy=true;
        syncToolbar();
        send(typeof pid==="number"?{op:"select",pid}:{op:"refresh"});
    };
    if (hasSettingsDraft()) modal(tr("重新读取设备"),note(tr("将丢弃当前未保存的编辑，从鼠标读取最新设置。")),tr("重新读取"),perform);
    else perform();
}

function apply(change,success) {
    if (!writable()) return;
    busy=true;
    pending={change,success};
    syncToolbar();
    document.body.classList.add("saving");
    $$("#footer button").forEach(button=>button.disabled=true);
    const submit=$('#footer [data-action="save"]');
    if (submit) submit.textContent=tr("正在核对…");
    send({op:"apply",session:device.session,change});
}

function announce(message) {
    toast(message);
    if (prefs.hud) native("hud",{text:message});
}

function handleState(message){
    const before=device;
    const noDpiEdit=!dirtyDpi();
    const switched=before.session!==message.data.session;
    device=message.data;
    hid=message.hid||{};
    reports=message.reports||{};
    if (message.models) models=message.models;
    selectModel(device.endpoint?.model);
    choices=message.choices;
    updateSummary();
    if (message.cause==="resume") {
        if (noDpiEdit && device.info) dpi=dpiValues();
        return;
    }
    if (device.battery && prefs.track && addSample(prefs.history,device.battery,Date.now())) store();
    if (switched || message.cause==="refresh") {
        if (!$("#modal").hidden) closeDialog();
        if (before.status!=="reading" && message.cause!=="refresh") announce(modelName()+" · "+statusLabel());
        busy=false;
        pending=null;
        document.body.classList.remove("saving");
        if (before.endpoint?.pid!==device.endpoint?.pid) {
            updateProduct();
            if (ui.page==="fx") ui.tab=hasLighting()?"light":"settings";
        }
        setDrafts();
        render();
        if (message.cause==="refresh" && before.status!=="reading" && online()) toast(tr("已重新读取鼠标"));
        return;
    }
    if (message.cause==="apply") {
        busy=false;
        document.body.classList.remove("saving");
        const result=pending;
        pending=null;
        if (result && !message.error) {
            switch (result.change.kind) {
                case "lighting":
                    lights=copy(lightValues());
                    rememberColors(result.change);
                    resetLighting(ui.color);
                    break;
                case "dpi":dpi=dpiValues();break;
                case "sensor":sensor=sensorValues();break;
                case "power":power=powerValues();break;
                case "button":resetButton();break;
                case "macro":resetButton();resetMacro();break;
            }
            toast(result.success);
        }
        if (message.error) toast(errorText(message.error)+tr("。请在设备页核对当前设置，部分更改可能已生效。"),true);
        if (result?.change.kind==="lighting" && ui.page==="fx" && current()==="light") {
            syncToolbar();
            updateStatus();
            renderPanel();
            return;
        }
        render();
        return;
    }
    if (device.info && before.info && before.info.active!==device.info.active) {
        if (noDpiEdit) dpi=dpiValues();
        if (ui.page==="performance" && message.cause==="dpi") testDpi(before.info.active,device.info.active);
        else announce(dpiLabel(device.info));
    }
    if (device.battery && before.battery) {
        if (device.battery.charging!==before.battery.charging) announce(`${device.battery.charging?tr("开始充电"):tr("停止充电")} · ${device.battery.level}%`);
        else if (device.battery.critical && !before.battery.critical) announce(`${tr("电量不足 · ")}${device.battery.level}%`);
    }
    if (message.cause==="calibration") announce(tr("传感器校准 · ")+(calibrations[device.calibration]??tr("状态未知")));
    if (ui.page==="fx") {
        updateStatus();
        if (ui.tab==="settings" && (["battery","info","calibration"].includes(ui.setting) || ui.setting==="dpi"&&noDpiEdit&&message.cause==="dpi")) renderPanel();
    } else if (["home","battery"].includes(ui.page)) renderPage();
    else if (ui.page==="performance") updateView();
}

function receive(message){
    switch(message.type) {
        case "toolbar":toolbarAction(message.action);break;
        case "system":
            if (updateLanguage(message.system)) render();
            else if (ui.page==="options") html("#systemOptions",systemOptions());
            if (message.error) toast(tr("macOS 设置失败，")+message.error,true);
            break;
        case "ready":
            updateLanguage(message.system);
            if (message.prefs) {
                Object.assign(prefs,JSON.parse(message.prefs));
                for (const item of [...prefs.presets,...prefs.history]) item.model ??= "AW610M";
            }
            if (message.snapshot) restoreInterfaceState(message.snapshot,message.state);
            else {
                render();
                if (message.state) handleState(message.state);
                else refresh();
            }
            break;
        case "state":handleState(message);break;
        case "parsed":parsedMacro(message);break;
        case "color":if (current()==="light" && lights) chooseRgb(message.rgb);break;
        case "started":beginMeasurement(message);break;
        case "sample":recordSample(message);break;
        case "exported":toast(tr("已导出预设"));break;
        case "import":importPresets(message.value);break;
        case "quit":
            if (pending || hasSettingsDraft()) native("show");
            if (pending) toast(tr("正在核对设备，请稍后退出"));
            else if (hasSettingsDraft()) modal(tr("退出 Alienware Command Center"),note(tr("未保存的编辑会丢失。")),tr("放弃编辑并退出"),()=>native("quit"));
            else native("quit");
            break;
        case "refresh":refresh();break;
        case "error":
            busy=false;
            pending=null;
            document.body.classList.remove("saving");
            render();
            toast(errorText(message.error),true);
            break;
    }
}

function cancelDraft(){
    switch(current()){
        case "light":lights=copy(lightValues());resetLighting();break;
        case "keys":resetButton();resetMacro();break;
        case "dpi":dpi=dpiValues();break;
        case "sensor":sensor=sensorValues();break;
        case "battery":power=powerValues();break;
    }
    ui.preset=null;
    renderPanel();
}

function saveCurrent(){
    if (!writable() || ui.page!=="fx" || $('#footer [data-action="save"]')?.disabled) return;
    if (ui.tab==="light") saveLights();
    if (ui.tab==="keys") saveKeys();
    if (ui.tab==="settings") saveSettings();
}

Object.assign(handlers,{
    refresh,info:()=>go("fx","settings","info"),cancel:cancelDraft,save:saveCurrent,
    dismiss:closeDialog,confirm:()=>{
        const callback=dialogAction;
        if (callback && callback()===false) return;
        closeDialog();
    }
});

function handleClick(event) {
    const el=event.target.closest("button,[data-zone],[data-key],[data-action]");
    if (!el || el.disabled) return;
    const d=el.dataset;
    if (d.page) return go(d.page);
    if (d.tab) return go("fx",d.tab);
    if (d.setting) return go("fx","settings",d.setting);
    if (d.zone!==undefined && ui.page==="fx" && lights && current()==="light") return selectZone(+d.zone);
    if (d.key && ui.page==="fx" && current()==="keys" && device.buttons) return selectButton(+d.key);
    if (d.action) handlers[d.action](el,event);
}

function handleKey(event) {
    if (!$("#modal").hidden) {
        if (event.key==="Escape") closeDialog();
        else if (event.key==="Enter" && event.target.tagName==="INPUT") handlers.confirm();
        else if (event.key==="Tab"){
            const nodes=$$("#modal input,#modal textarea,#modal select,#modal button:not(:disabled)");
            if (event.shiftKey && document.activeElement===nodes[0]) {event.preventDefault();nodes[nodes.length-1].focus();}
            else if (!event.shiftKey&&document.activeElement===nodes[nodes.length-1]) {event.preventDefault();nodes[0].focus();}
        }
        return;
    }
    if (event.key==="Escape" && ui.page==="performance" && measure.running){
        event.preventDefault();
        native("stop");
        return;
    }
    if (effectKey(event)) return;
    if (ui.page==="fx" && event.target.matches("[data-key]") && ["Enter"," "].includes(event.key)) {
        event.preventDefault();
        selectButton(+event.target.dataset.key);
        return;
    }
    const typing=event.target.matches("input,textarea,select");
    if (event.metaKey && event.key==="s"){event.preventDefault();saveCurrent();}
    if (event.metaKey && event.key==="[" && !typing) previous();
    if (event.metaKey && event.key.toLowerCase()==="z"&&!typing&&ui.page==="fx"&&ui.tab==="light") {
        event.preventDefault();
        historyStep(event.shiftKey?1:-1);
    }
    if (event.key==="Escape"&&!typing&&pages.length) previous();
}

changes.deviceId=el=>{
    const pid=+el.value;
    el.value=device.endpoint.pid;
    refresh(pid);
};

function start(){
    for (const template of $$("template.mouse")) {
        art.set(template.content.querySelector("svg").getAttribute("aria-label"),template.content);
    }
    const system=matchMedia("(prefers-color-scheme: light)");
    const syncAppearance=()=>document.body.classList.toggle("os-light",system.matches);
    syncAppearance();
    system.addEventListener("change",syncAppearance);
    window.receive=receive;
    document.addEventListener("mousedown",event=>{
        if (event.button!==0 || !$("#modal").hidden) return;
        const surface=event.target.closest("#devices,#stage,.test-head,.test-tabs,.page-title,.hero,#rail");
        if (!surface || event.target.closest("button,input,select,label,[data-key],[data-zone],.select")) return;
        event.preventDefault();
        native("drag");
    });
    document.addEventListener("click",handleClick);
    document.addEventListener("keydown",handleKey);
    document.addEventListener("change",e=>changes[e.target.id]?.(e.target));
    document.addEventListener("input",e=>inputs[e.target.id]?.(e.target));
    $("#toast").onclick=()=>$("#toast").hidden=true;
    initPalette();
    native("ready");
}
