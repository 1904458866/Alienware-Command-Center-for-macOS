const pagesById={home:homePage,performance:performancePage,library:libraryPage,battery:batteryPage,options:optionsPage,about:aboutPage};

function restoreProduct(){
    const product=$("#page #product");
    if (product) $("#stage").insertBefore(product,$("#stageBottom"));
}

function renderPage(){
    restoreProduct();
    const history=ui.page==="battery"?batterySeries():null;
    html("#page",pagesById[ui.page](history));
    if (history?.points.length) inspectBattery(history.points);
    if (ui.page==="home") {
        $("#homeMouse").append($("#product"));
        updateStatus();
    }
    if (ui.page==="performance") renderTest();
}

function presetLine(kind){
    const options=[[-1,kind==="macro"?tr("板载内容"):tr("当前设置")]];
    prefs.presets.forEach((p,i)=>{if(p.kind===kind&&p.model===model.name)options.push([i,p.name]);});
    const chosen=ui.preset?.kind===kind?prefs.presets.indexOf(ui.preset):-1;
    return `<div class="preset"><span>${kind==="light"?tr("ALIENFX™ 预设"):tr("本地预设")}</span>
        ${select("preset",tr("选择本地预设"),options,chosen)}
        ${tool("savePreset",tr("另存为本地预设"),"plus")}</div>`;
}

function presetData(kind){
    if (kind==="light") return lights;
    if (kind==="dpi") return dpi;
    if (kind==="sensor") return sensor;
    if (kind==="macro") return macro.actions;
}

function savePreset(){
    const kind=ui.editor&&ui.tab==="keys"?"macro":current();
    if (kind==="macro" && (pendingSequence() || macro.parsing)) return toast(tr("请先生成动作，再保存预设"),true);
    const data=copy(presetData(kind));
    if (!validPreset({kind,data,name:tr("检查"),model:model.name})) return toast(tr("当前参数或动作不完整，无法另存为预设"),true);
    if ($("#panel :invalid")) return toast(tr("请先检查输入的数值"),true);
    modal(tr("另存为本地预设"),`<label class="spec">${presetKinds[kind]} · ${tr("预设名称")}<input id="presetName" maxlength="48" placeholder="${tr("输入名称")}" required></label>
        ${note(tr("仅保存到这台 Mac，不会写入鼠标。")) }<div id="presetError"></div>`,tr("保存"),()=>{
        const name=$("#presetName").value.trim();
        if (!name||prefs.presets.some(p=>p.model===model.name&&p.kind===kind&&p.name===name)) {
            html("#presetError",note(tr("请输入未使用的预设名称"),true));return false;
        }
        ui.preset={name,kind,data,model:model.name};
        prefs.presets.push(ui.preset);
        store();renderPanel();toast(tr("已添加到预设库"));
    });
}

function loadPreset(index,confirmed=false) {
    if (!confirmed && dirtyKey() && (index===-1 ? ui.tab==="keys" : prefs.presets[index].kind==="macro")) {
        const selector=$("#preset");
        if (selector) selector.value=prefs.presets.indexOf(ui.preset);
        return discardKey(()=>loadPreset(index,true));
    }
    if (index===-1) {
        if (ui.editor&&ui.tab==="keys") {resetMacro();ui.preset=null;renderPanel();}
        else cancelDraft();
        return;
    }
    const p=prefs.presets[index];
    if (!online() || (p.kind==="light"&&!lights) || (["dpi","sensor"].includes(p.kind)&&!device.info))
        return toast(tr("请先连接鼠标并读取当前设置"),true);
    if (p.model!==model.name) return toast(tr("此预设属于 ")+p.model,true);
    if (p.kind==="dpi" && p.data.rates?.some(v=>!rateCodes().includes(v))) return toast(tr("请使用 USB 有线连接载入 8000 Hz 预设"),true);
    if (p.kind==="light"){
        const before=lights;
        lights=copy(p.data);
        checkpoint(before);
        ui.color=0;heldHue=null;ui.zone=lights.length>1&&lights.every(z=>same(z,lights[0]))?0:1;
    }
    if (p.kind==="dpi") dpi=copy(p.data);
    if (p.kind==="sensor") sensor=copy(p.data);
    if (p.kind==="macro"){
        if (!device.buttons) return toast(tr("无法核对现有按键绑定，请重新读取鼠标"),true);
        if (ui.page!=="fx" || ui.tab!=="keys" || !ui.editor) {
            const free=device.slots.findIndex((s,i)=>slotReady(i+1)&&!s.count&&!slotUsers(i+1).length);
            if (free<0) return toast(tr("请先在按键页选择可写的宏槽"),true);
            ui.slot=free+1;
            resetButton();
            resetMacro();
            ui.editor=true;
        }
        if (!slotReady(ui.slot)) return toast(tr("该槽位无法写入"),true);
        macro.actions=copy(p.data);
        macro.error="";macro.spec="";macro.generated="";macro.parsing=false;
    }
    ui.preset=p;
    if (p.kind==="light") go("fx","light");
    if (p.kind==="macro") go("fx","keys");
    if (["sensor","dpi"].includes(p.kind)) go("fx","settings",p.kind);
    toast(tr("已载入预设，尚未写入鼠标"));
}

function importPresets(value){
    let list;
    try {list=readPresets(value);}
    catch(error){toast(error instanceof SyntaxError?tr("文件不是有效的 JSON"):error.message,true);return;}
    const additions=[];
    for (const item of list){
        if (![...prefs.presets,...additions].some(p=>p.model===item.model&&p.kind===item.kind&&p.name===item.name)) additions.push(item);
    }
    if (!additions.length) return toast(tr("没有新的预设可导入"));
    modal(tr("导入本地预设"),note(tr("将添加 {0} 项预设，跳过 {1} 项重名内容。导入不会写入设备。",additions.length,list.length-additions.length)),tr("导入"),()=>{
        prefs.presets.push(...additions);store();go("library");
    });
}

function libraryPage(){
    const cards=prefs.presets.map((p,i)=>{
        const owner=models.find(m=>m.name===p.model);
        const preview=p.kind==="light"?`<div class="sample-zones">${p.data.map(z=>`<i style="background:${zonePaint(z)}"></i>`).join("")}</div>`:
            p.kind==="dpi"?p.data.dpi.join(" · "):p.kind==="sensor"?
            [p.data.rate!=null?rateText(p.data.rate,owner):"",p.data.lod!=null?lodText(p.data.lod,owner):""].filter(Boolean).join(" / "):actionCount(p.data.length);
        return `<div class="preset-entry" data-index="${i}">
            <span>${presetKinds[p.kind]}</span><strong>${esc(p.name)}<small>${esc(p.model)}</small></strong><div>${preview}</div>
            ${action("loadPreset",tr("载入"),"","outlined",!online()||p.model!==model.name)}${tool("removePreset",tr("删除预设"),"trash")}</div>`;
    }).join("");
    return `<div class="wide">
        <div class="row page-title"><h2>${tr("我的预设")}</h2><span class="spacer"></span>${action("import",tr("导入"),"","outlined")}
        ${action("export",tr("导出全部"),"save","primary",!prefs.presets.length)}</div>
        <div class="sheet">${cards||`<div class="empty">${icon("library")}<h3>${tr("尚无本地预设")}</h3>
            ${note(tr("在灯光、DPI、控制或宏编辑页点击预设旁的 +，将当前设置保存到这里。"))}
            ${hasLighting()?action("lighting",tr("打开灯光页"),"light","outlined"):action("openDpi",tr("打开 DPI 设置"),"tune","outlined")}</div>`}</div>
        ${note(tr("载入只更新编辑区。确认效果后，在对应页面单独保存到鼠标。导出的文件包含已保存的宏动作。"))}
    </div>`;
}

function gauge(name,value,unit,percent) {
    const fraction=percent==null?0:clamp(percent,0,1);
    return `<div class="gauge">
        <svg viewBox="0 0 120 104"><g fill="none" stroke-width="4" transform="rotate(133 60 60)">
            <circle cx="60" cy="60" r="52" stroke="var(--line)" stroke-dasharray="249 327"/>
            <circle cx="60" cy="60" r="52" stroke="var(--accent)" stroke-dasharray="${fraction*249} 327"/>
            <circle cx="60" cy="60" r="46" stroke="var(--line)" stroke-width=".55"/>
        </g></svg>
        <div><strong>${value??"—"}</strong><small>${unit}</small></div><span>${name}</span></div>`;
}

function homePage(){
    const d=device.info,b=device.battery;
    return `<div class="home">
        <div class="hero">
            <div class="home-name"><small>ALIENWARE</small><h1 class="${isPro(model)?"pro":""}">${isPro(model)?"Pro Mouse":model?modelName():tr("鼠标")}</h1><p>${esc(statusLabel())}　${d?skuName(d):""}</p>
                ${hasLighting()?action("lighting",tr("AlienFX 灯光"),"light","primary"):action("openDpi",tr("外设设置"),"tune","primary")}</div>
            <div id="homeMouse"></div>
            <div class="home-detail">${d?details([[tr("鼠标固件"),d.firmware],[tr("接收器"),d.receiver],[tr("板载配置"),d.profile],[tr("宏槽占用"),usedSlots()+" / "+model.slots]]):note(bluetooth()?tr("此设备的蓝牙连接仅支持输入测试。"):errorText(device.errors.connection)||tr("请连接支持的 Alienware 鼠标"))}
                ${action("info",tr("设备详情"),"info","outlined")}</div>
        </div>
        <div class="gauges">
            <button data-action="openDpi">${gauge(tr("当前 DPI"),d?activeDpi(d):null,d?tr("第 {0} 档",d.active+1):"",d?activeDpi(d)/model.maxDpi:null)}</button>
            <button data-action="testRate">${gauge(tr("配置回报率"),d?rateHz(d.rate):null,"Hz",d?rateHz(d.rate)/rateHz(rateCodes()[0]):null)}</button>
            ${hasBattery()?`<button data-page="battery">${gauge(tr("电池"),b?.level,b?.charging?tr("充电中"):"%",b?b.level/100:null)}</button>`:
                `<button data-page="performance">${gauge(tr("鼠标测试"),hid.size,tr("字节 / 报告"),null)}</button>`}
            <button data-action="openKeys">${gauge(tr("已用宏槽"),online()?usedSlots():null,model?"/ "+model.slots:"",online()?usedSlots()/model.slots:null)}</button>
        </div>
    </div>`;
}

const sampleCount=n=>n===1?tr("1 个采样点"):tr("{0} 个采样点",n);

function batterySeries(){
    const now=Date.now(),start=now-ui.hours*3600000;
    const samples=prefs.history.filter(p=>p.model===model?.name&&p.time>=start&&p.time<=now);
    if (!samples.length) return {points:[]};

    let low=100,high=0,duration=0,breaks=0;
    const points=samples.map((p,i)=>{
        low=Math.min(low,p.level);
        high=Math.max(high,p.level);
        const interval=i?p.time-samples[i-1].time:0;
        const gap=interval>900000;
        if (gap) breaks++;
        else duration+=interval;
        return {...p,gap,duration,breaks};
    });
    const step=[1,2,5,10,15,20,25].find(n=>n*4>=Math.min(100,high-low+2));
    const min=clamp(Math.round((low+high)/2)-2*step,0,100-4*step);
    const gapWidth=breaks?Math.min(6,24/breaks):0;
    for(const [i,p] of points.entries()){
        p.x=duration ? p.duration/duration*(100-gapWidth*breaks)+gapWidth*p.breaks :
            points.length===1?50:i/(points.length-1)*100;
        p.y=100-(p.level-min)*25/step;
    }
    return {points,low,high,min,step,breaks};
}

function batteryPath(segment){
    const knots=[];
    const unitStep=(a,b)=>a && b && Math.abs(a.level-b.level)===1;
    for(let i=0;i<segment.length;){
        let j=i;
        while(j+1<segment.length && segment[j+1].level===segment[i].level) j++;
        const first=segment[i],last=segment[j],next=segment[j+1];
        if (i<j && !unitStep(segment[i-1],first)) knots.push(first);
        knots.push({x:(first.x+last.x)/2,y:first.y});
        if (unitStep(last,next)) knots.push({x:(last.x+next.x)/2,y:(last.y+next.y)/2});
        else if (i<j) knots.push(last);
        i=j+1;
    }
    const slope=(a,b)=>(b.y-a.y)/(b.x-a.x);
    const tangents=knots.map((p,i)=>{
        if (!i || i===knots.length-1) return 0;
        const a=slope(knots[i-1],p),b=slope(p,knots[i+1]);
        return a*b>0?2*a*b/(a+b):0;
    });
    let path=`M${knots[0].x} ${knots[0].y}`,index=0;
    for(let i=1;i<knots.length;i++){
        const a=knots[i-1],b=knots[i],dx=(b.x-a.x)/3;
        const c1=a.y+dx*tangents[i-1],c2=b.y-dx*tangents[i];
        path+=`C${a.x+dx} ${c1} ${b.x-dx} ${c2} ${b.x} ${b.y}`;
        while(index<segment.length && segment[index].x<=b.x){
            const p=segment[index++],t=(p.x-a.x)/(b.x-a.x),u=1-t;
            p.curveY=u*u*u*a.y+3*u*u*t*c1+3*u*t*t*c2+t*t*t*b.y;
        }
    }
    return path;
}

function batteryChart({points,min,step}){
    const layers=[],markers=[],labels=[];
    let first=0,lastLabel=-Infinity;
    for (const [i,p] of points.entries()){
        const next=points[i+1],end=!next || next.gap;
        if (p.gap && p.x-points[i-1].x>1.5) markers.push(`<i class="time-break" style="left:${(points[i-1].x+p.x)/2}%"></i>`);
        if (end || p.charging!==next.charging){
            const state=p.charging?" charging":"";
            if (i>first){
                const path=batteryPath(points.slice(first,i+1));
                layers.push(`<path class="area${state}" d="${path}V100H${points[first].x}Z"/>
                    <path class="trace${state}" d="${path}" vector-effect="non-scaling-stroke"/>`);
            }
            if (end && (first===i || !next)) markers.push(`<i class="marker${state}" style="left:${p.x}%;top:${p.y}%"></i>`);
            first=end?i+1:i;
        }
        if (!next || (p.x-lastLabel>=18 && p.x<=82)){
            const d=new Date(p.time);
            const label=ui.hours<=24?timeLabel(p.time):`${d.getMonth()+1}/${d.getDate()} · ${timeLabel(p.time)}`;
            labels.push(`<span style="left:${p.x}%">${label}</span>`);
            lastLabel=p.x;
        }
    }
    const grid=Array.from({length:5},(_,i)=>`<div class="grid-line" style="bottom:${i*25}%"><span>${min+i*step}%</span></div>`).join("");
    return `<div class="battery-chart" role="img" aria-label="${tr("电量趋势")}">
        ${grid}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs><linearGradient id="batteryFill" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
                <stop stop-color="var(--trend)" stop-opacity=".26"/><stop offset="1" stop-color="var(--trend)" stop-opacity="0"/></linearGradient>
                <linearGradient id="chargingFill" href="#batteryFill">
                <stop stop-color="var(--charging)" stop-opacity=".22"/><stop offset="1" stop-color="var(--charging)" stop-opacity="0"/></linearGradient>
            </defs>${layers.join("")}
        </svg>
        <div class="time-axis">${labels.join("")}</div>${markers.join("")}
        <div class="probe" hidden><i class="marker"></i><span></span></div>
    </div>`;
}

function inspectBattery(points){
    const plot=$(".battery-chart"),guide=plot.querySelector(".probe"),dot=guide.querySelector("i"),caption=guide.querySelector("span");
    plot.onpointerleave=()=>guide.hidden=true;
    plot.onpointermove=event=>{
        const box=plot.getBoundingClientRect();
        const x=100*(event.clientX-box.left)/box.width;
        let left=0,right=points.length-1;
        while(left<right){
            const mid=(left+right)>>1;
            if (points[mid].x<x) left=mid+1;
            else right=mid;
        }
        const p=left && x-points[left-1].x<points[left].x-x?points[left-1]:points[left];
        guide.hidden=false;
        guide.style.left=p.x+"%";
        dot.style.top=(p.curveY??p.y)+"%";
        dot.classList.toggle("charging",p.charging);
        caption.textContent=`${dateLabel(p.time)}　${p.level}% · ${p.charging?tr("充电中"):tr("未充电")}`;
        caption.style.top=p.y>50?"12%":"72%";
        caption.style.transform=p.x>50?"translateX(calc(-100% - 12px))":"translateX(12px)";
    };
}

function batteryPage(data){
    const b=device.battery,{points,low,high,breaks}=data;
    const events=points.filter((p,i)=>i?p.charging!==points[i-1].charging||p.critical!==points[i-1].critical:p.critical||p.charging);
    return `<div class="wide history">
        <div class="row page-title"><h2>${tr("电池记录")}</h2><span class="spacer"></span>
        <div class="segments time-tabs">${[[6,tr("6 小时")],[24,tr("24 小时")],[168,tr("7 天")],[720,tr("30 天")]].map(([h,name])=>`<button class="${active(ui.hours===h)}" data-action="period" data-hours="${h}">${name}</button>`).join("")}</div></div>
        <section class="sheet history-card">
            <div class="row battery-header">
                <strong class="battery-percent">${b?b.level+"%":"—"}</strong>
                <div><b>${modelName()}</b><small>${b?b.charging?tr("正在充电"):b.critical?tr("低电量"):tr("未充电"):tr("当前没有电量数据")}</small></div>
                <span class="spacer"></span>
                ${points.length?`<div class="extreme"><small>${tr("最高电量")}</small><b>${high}%</b></div><div class="extreme"><small>${tr("最低电量")}</small><b>${low}%</b></div>`:""}
            </div>
            ${points.length?batteryChart(data):`<div class="empty chart-empty">${icon("battery")}<h3>${tr("这段时间没有电量记录")}</h3></div>`}
            ${points.length===1?note(tr("刚刚收到第一个读数。获得更多采样后会显示曲线。")):""}
            <div class="row history-key">
                <span class="trend-key">${tr("电量趋势")}</span>
                ${points.some(p=>p.charging)?`<span class="trend-key charging">${tr("充电中")}</span>`:""}
                ${breaks?`<span class="break-key">${tr("已折叠超过 15 分钟的空档")}</span>`:""}
                <span class="spacer"></span>${prefs.track?sampleCount(points.length):tr("本机电量记录已暂停。")}
            </div>
        </section>
        ${events.length?`<h3>${tr("充电与低电量记录")}</h3><section class="sheet events">${events.slice(-12).reverse().map(p=>`<div class="row"><span>${dateLabel(p.time)}</span><span class="spacer"></span>${p.critical?tr("低电量 · "):""}${p.charging?tr("充电中"):tr("未充电")}　${p.level}%</div>`).join("")}</section>`:""}
    </div>`;
}

function systemOptions(){
    const {login,menuBar,dock,hideDockOnClose}=systemState;
    const loginText={
        on:tr("已加入 macOS 登录项，下次登录时会在后台启动。"),
        off:tr("使用 macOS 登录项。建议先把应用放入「应用程序」文件夹。"),
        approval:tr("已申请注册，请在系统设置的「登录项与扩展」中允许 Alienware Command Center。"),
        unsupported:tr("设置登录启动需要 macOS 13 或更高版本。"),
        unknown:tr("请在系统设置中核对登录项状态。")
    };
    const toggle=(id,label,on,off)=>`<label class="system-toggle">${label}
        <input type="checkbox" role="switch" id="${id}"${checked(on)}${disabled(off)}></label>`;
    return `<div class="system-entry">
        ${toggle("login",tr("登录时自动启动"),login==="on"||login==="approval",["unsupported","unknown"].includes(login))}
        <div class="row">${note(loginText[login],login==="approval")}
        ${login!=="unsupported"?action("loginSettings",tr("管理登录项…"),"","settings-link"):""}</div></div>
        <div class="system-entry">
        ${toggle("menuBar",tr("在菜单栏显示图标"),menuBar,!dock||hideDockOnClose)}
        ${toggle("dock",tr("在程序坞显示图标"),dock,!menuBar)}
        ${toggle("hideDockOnClose",tr("关闭窗口时隐藏程序坞图标"),dock&&hideDockOnClose,!menuBar||!dock)}
        ${note(tr("保留一个入口即可随时打开控制中心。关闭窗口后应用继续运行，按 ⌘ Q 可退出。"))}</div>`;
}

changes.language=el=>native("language",{value:el.value});

function optionsPage(){
    return `<div class="wide narrow"><div class="row page-title"><h2>${tr("应用偏好设置")}</h2></div>
        <section class="sheet options"><div class="row"><label for="language">${tr("界面语言")}</label><span class="spacer"></span>
            ${select("language",tr("界面语言"),[["system",tr("跟随 macOS")],["zh-Hans","简体中文"],["en","English"]],systemState.language)}</div></section>
        <section class="sheet options" id="systemOptions">${systemOptions()}</section>
        <section class="sheet options">
        <div class="row"><span>${tr("界面外观")}</span><span class="spacer"></span>${select("theme",tr("界面外观"),[["dark",tr("深色")],["light",tr("浅色")],["system",tr("跟随 macOS")]],prefs.theme)}</div>
        ${check("motion",tr("播放灯光预览动画"),prefs.motion)}
        ${note(tr("开启 macOS 的「减弱动态效果」时，灯效会显示为静态颜色。"))}
        ${check("hud",tr("应用在后台时显示 DPI 和充电状态提醒"),prefs.hud)}
        ${check("track",tr("在本机保留 30 天电量记录"),prefs.track)}
        <div class="row"><small>${sampleCount(prefs.history.length)}</small><span class="spacer"></span>${action("clearHistory",tr("清除记录"),"trash","outlined",!prefs.history.length)}</div>
        </section>
        <h3>${tr("连接与保存")}</h3>
        ${note(tr("连接、唤醒和刷新只读取设备。灯光、按键、宏和 DPI 分别保存。应用退出时停止读取，不安装后台服务。"))}
        ${note(tr("电量记录和本地预设仅保存在这台 Mac。按住 ⌥ 点击已收藏的颜色可以移除它。"))}
    </div>`;
}

function aboutPage(){
    return `<div class="wide narrow"><div class="row page-title"><h2>${tr("使用帮助")}</h2><span class="spacer"></span>Alienware Command Center</div>
        <section class="sheet help">
        ${note(tr("macOS 版由白云开发和维护，适用于 ")+models.map(m=>m.name).join(tr("、"))+tr("。此应用非 Dell 官方产品。"))}
        <h3>${tr("灯光与调色")}</h3>
        ${note(tr("在底部选择灯区，拖动色轮调色相和饱和度，沿外圈右侧调整明度。色块、RGB 和 HEX 保持同步。灯区亮度独立调节。选择全部区域时，只统一你改过的参数。"))}
        <h3>${tr("按键与宏")}</h3>
        ${note(tr("选择实体按键后可直接绑定，也可编辑当前鼠标的板载宏槽。按键序列支持 cmd+c、option+left、hello、delay:100。媒体键和自定义组合键通过宏槽保存。"))}
        <h3>${tr("连接与诊断")}</h3>
        ${note(tr("请使用 USB 线或原装 2.4 GHz 接收器调整设置。蓝牙仅支持输入测试。电量显示取决于型号和连接方式。若无法读取，退出其他鼠标控制工具，再重新读取。"))}
        <h3>${tr("鼠标测试")}</h3>
        ${note(tr("点击「开始测试」后，按键、滚轮、轨迹和回报率会同时记录。将指针移到图表或鼠标图上进行操作，按 Esc 可提前结束。切换页面或窗口会停止测试。仅在本次运行中保留结果。"))}
        ${note(tr("测试使用这只鼠标的输入报告，可能需要在「系统设置 → 隐私与安全性 → 输入监控」中允许本应用。"))}
        <h3>${tr("快捷键")}</h3>
        ${details([[tr("重新读取"),"⌘ R"],[tr("保存当前页"),"⌘ S"],[tr("撤销 / 重做调色"),"⌘ Z / ⇧ ⌘ Z"],[tr("返回"),"⌘ ["]])}
        </section></div>`;
}

Object.assign(handlers,{
    loginSettings:()=>native("loginSettings"),
    savePreset,lighting:()=>go("fx","light"),openDpi:()=>go("fx","settings","dpi"),openKeys:()=>go("fx","keys"),
    loadPreset:el=>loadPreset(+el.closest(".preset-entry").dataset.index),
    removePreset:el=>{
        const index=+el.closest(".preset-entry").dataset.index;
        modal(tr("删除本地预设"),note(tr("将删除「{0}」，鼠标配置保持不变。",prefs.presets[index].name)),tr("删除"),()=>{
            prefs.presets.splice(index,1);store();renderPage();
        });
    },
    import:()=>native("import"),export:()=>native("export",{value:JSON.stringify({format:"AWCC/3",presets:prefs.presets},null,2)}),
    period:el=>{ui.hours=+el.dataset.hours;renderPage();},
    clearHistory:()=>modal(tr("清除电量记录"),note(tr("将删除这台 Mac 上的全部电量采样，此操作无法撤销。")),tr("清除"),()=>{
        prefs.history=[];store();renderPage();
    })
});
for (const key of ["login","menuBar","dock","hideDockOnClose"]) changes[key]=el=>{
    el.disabled=true;
    native("system",{key,enabled:el.checked});
};
changes.preset=el=>loadPreset(+el.value);
changes.theme=el=>{prefs.theme=el.value;store();render();};
for (const key of ["motion","hud","track"]) changes[key]=el=>{prefs[key]=el.checked;store();};
