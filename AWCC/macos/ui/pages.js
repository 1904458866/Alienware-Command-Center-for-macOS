const pagesById={home:homePage,performance:performancePage,library:libraryPage,battery:batteryPage,options:optionsPage,about:aboutPage};

function restoreProduct(){
    const product=$("#page #product");
    if (product) $("#stage").insertBefore(product,$("#stageBottom"));
}

function renderPage(){
    restoreProduct();
    html("#page",pagesById[ui.page]());
    if (ui.page==="home") {
        $("#homeMouse").append($("#product"));
        updateStatus();
    }
    if (ui.page==="performance") renderTest();
}

function presetLine(kind){
    const options=[[-1,kind==="macro"?"板载内容":"当前设置"]];
    prefs.presets.forEach((p,i)=>{if(p.kind===kind)options.push([i,p.name]);});
    const chosen=ui.preset?.kind===kind?prefs.presets.indexOf(ui.preset):-1;
    return `<div class="preset"><span>${kind==="light"?"ALIENFX™ 预设":"本地预设"}</span>
        ${select("preset","选择本地预设",options,chosen)}
        ${tool("savePreset","另存为本地预设","plus")}</div>`;
}

function presetData(kind){
    if (kind==="light") return lights;
    if (kind==="dpi") return dpi;
    if (kind==="sensor") return sensor;
    if (kind==="macro") return macro.actions;
}

function savePreset(){
    const kind=ui.editor&&ui.tab==="keys"?"macro":current();
    if (kind==="macro" && (pendingSequence() || macro.parsing)) return toast("请先生成动作，再保存预设",true);
    const data=copy(presetData(kind));
    if (!validPreset({kind,data,name:"检查"})) return toast("当前参数或动作不完整，无法另存为预设",true);
    if ($("#panel :invalid")) return toast("请先检查输入的数值",true);
    modal("另存为本地预设",`<label class="spec">${presetKinds[kind]}预设名称<input id="presetName" maxlength="48" placeholder="输入名称" required></label>
        ${note("仅保存到这台 Mac，不会写入鼠标。") }<div id="presetError"></div>`,"保存",()=>{
        const name=$("#presetName").value.trim();
        if (!name||prefs.presets.some(p=>p.kind===kind&&p.name===name)) {
            html("#presetError",note("请输入未使用的预设名称",true));return false;
        }
        ui.preset={name,kind,data};
        prefs.presets.push(ui.preset);
        store();renderPanel();toast("已添加到预设库");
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
        return toast("请先连接鼠标并读取当前设置",true);
    if (p.kind==="light"){
        const before=lights;
        lights=copy(p.data);
        checkpoint(before);
        ui.color=0;heldHue=null;ui.zone=same(lights[0],lights[1])?0:1;
    }
    if (p.kind==="dpi") dpi=copy(p.data);
    if (p.kind==="sensor") sensor=copy(p.data);
    if (p.kind==="macro"){
        if (!device.buttons) return toast("无法核对现有按键绑定，请重新读取鼠标",true);
        if (ui.page!=="fx" || ui.tab!=="keys" || !ui.editor) {
            const free=device.slots.findIndex((s,i)=>slotReady(i+1)&&!s.count&&!slotUsers(i+1).length);
            if (free<0) return toast("请先在按键页选择可写的宏槽",true);
            ui.slot=free+1;
            resetButton();
            resetMacro();
            ui.editor=true;
        }
        if (!slotReady(ui.slot)) return toast("该槽位无法写入",true);
        macro.actions=copy(p.data);
        macro.error="";macro.spec="";macro.generated="";macro.parsing=false;
    }
    ui.preset=p;
    if (p.kind==="light") go("fx","light");
    if (p.kind==="macro") go("fx","keys");
    if (["sensor","dpi"].includes(p.kind)) go("fx","settings",p.kind);
    toast("已载入预设，尚未写入鼠标");
}

function importPresets(value){
    let list;
    try {list=readPresets(value);}
    catch(error){toast(error instanceof SyntaxError?"文件不是有效的 JSON":error.message,true);return;}
    const additions=[];
    for (const item of list){
        if (![...prefs.presets,...additions].some(p=>p.kind===item.kind&&p.name===item.name)) additions.push(item);
    }
    if (!additions.length) return toast("没有新的预设可导入");
    modal("导入本地预设",note(`将添加 ${additions.length} 项预设，跳过 ${list.length-additions.length} 项重名内容。导入不会写入设备。`),"导入",()=>{
        prefs.presets.push(...additions);store();go("library");
    });
}

function libraryPage(){
    const cards=prefs.presets.map((p,i)=>{
        const preview=p.kind==="light"?`<div class="sample-zones">${p.data.map(z=>`<i style="background:${zonePaint(z)}"></i>`).join("")}</div>`:
            p.kind==="dpi"?p.data.dpi.join(" · "):p.kind==="sensor"?rateText(p.data.rate)+" / "+lodText(p.data.lod):p.data.length+" 个动作";
        return `<div class="preset-entry" data-index="${i}">
            <span>${presetKinds[p.kind]}</span><strong>${esc(p.name)}</strong><div>${preview}</div>
            ${action("loadPreset","载入","","outlined",!online())}${tool("removePreset","删除预设","trash")}</div>`;
    }).join("");
    return `<div class="wide">
        <div class="row page-title"><h2>我的预设</h2><span class="spacer"></span>${action("import","导入","","outlined")}
        ${action("export","导出全部","save","primary",!prefs.presets.length)}</div>
        <div class="sheet">${cards||`<div class="empty">${icon("library")}<h3>尚无本地预设</h3>
            ${note("在灯光、DPI、控制或宏编辑页点击预设旁的 +，将当前设置保存到这里。")}
            ${action("lighting","打开灯光页","light","outlined")}</div>`}</div>
        ${note("载入只更新编辑区。确认效果后，在对应页面单独保存到鼠标。导出的文件包含已保存的宏动作。")}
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
            <div class="home-name"><small>ALIENWARE</small><h1>AW610M</h1><p>${esc(statusLabel())}　${d?skuName(d):""}</p>
                ${action("lighting","AlienFX 灯光","light","primary")}</div>
            <div id="homeMouse"></div>
            <div class="home-detail">${d?details([["鼠标固件",d.firmware],["接收器",d.receiver],["板载配置",d.profile],["宏槽占用",usedSlots()+" / 10"]]):note(device.errors.connection||"请连接 AW610M")}
                ${action("info","设备详情","info","outlined")}</div>
        </div>
        <div class="gauges">
            <button data-action="openDpi">${gauge("当前 DPI",d?activeDpi(d):null,d?"第 "+(d.active+1)+" 档":"",d?activeDpi(d)/16000:null)}</button>
            <button data-action="testRate">${gauge("配置回报率",d&&d.rate<4?Math.round(1000/(d.rate+1)):null,"Hz",d&&d.rate<4?1/(d.rate+1):null)}</button>
            <button data-page="battery">${gauge("电池",b?.level,b?.charging?"充电中":"%",b?b.level/100:null)}</button>
            <button data-action="openKeys">${gauge("已用宏槽",online()?usedSlots():null,"/ 10",online()?usedSlots()/10:null)}</button>
        </div>
    </div>`;
}

function chart(points,max,xMin,xMax,labels,gap=Infinity,divisions=4) {
    const w=830,h=212;
    const x=t=>45+(t-xMin)/(xMax-xMin)*w;
    const y=n=>16+(1-n/max)*h;
    const tick=Array.from({length:divisions+1},(_,i)=>`<line x1="45" y1="${y(i*max/divisions)}" x2="875" y2="${y(i*max/divisions)}"/><text x="34" y="${y(i*max/divisions)+4}" text-anchor="end">${Math.round(i*max/divisions)}</text>`).join("");
    const times=labels.map((label,i)=>`<text x="${45+i*w/(labels.length-1)}" y="253" text-anchor="middle">${esc(label)}</text>`).join("");
    let path="",prior=null;
    for(const p of points){
        if (p.n==null) {prior=null;continue;}
        path+=(prior&&p.t-prior.t<=gap?"L":"M")+x(p.t)+" "+y(p.n);
        prior=p;
    }
    const dots=points.filter((p,i)=>p.n!=null && (points.length<=120 || p.charging!=null || i===points.length-1 || points[i-1]?.n==null)).map(p=>`<circle cx="${x(p.t)}" cy="${y(p.n)}" r="${points.length<3?4:2.2}" fill="${p.charging?"#60ee8c":"var(--accent)"}"><title>${esc(p.label)}</title></circle>`).join("");
    return `<svg class="chart" viewBox="0 0 910 266" role="img" aria-label="按采样时间绘制的曲线"><g>${tick}${times}</g><path d="${path}"/>${dots}</svg>`;
}

function batteryPage(){
    const b=device.battery;
    const now=Date.now(),span=ui.hours*3600000,start=now-span;
    const samples=prefs.history.filter(p=>p.time>=start&&p.time<=now);
    const points=samples.map(p=>({t:p.time,n:p.level,charging:p.charging,label:dateLabel(p.time)+" · "+p.level+"%"+(p.charging?" · 充电":"")}));
    const labels=Array.from({length:5},(_,i)=>{
        const t=start+i*span/4,d=new Date(t);
        return ui.hours<=24?timeLabel(t):d.getMonth()+1+"/"+d.getDate();
    });
    const events=samples.filter((p,i)=>!i||p.charging!==samples[i-1].charging||p.critical!==samples[i-1].critical);
    return `<div class="wide">
        <div class="row page-title"><h2>电池记录</h2><span class="spacer"></span>
        <div class="segments time-tabs">${[[6,"6 小时"],[24,"24 小时"],[168,"7 天"],[720,"30 天"]].map(([h,name])=>`<button class="${active(ui.hours===h)}" data-action="period" data-hours="${h}">${name}</button>`).join("")}</div></div>
        <section class="sheet">
            <div class="row"><strong class="battery-percent">${b?b.level+"%":"—"}</strong><span>${b?b.charging?"正在充电":b.critical?"低电量":"未充电":online()&&!wireless()?"有线连接不提供电量":"当前没有电量数据"}</span>
            <span class="spacer"></span><span>${samples.length} 个采样点</span></div>
            ${points.length?chart(points,100,start,now,labels,900000):`<div class="empty chart-empty">${icon("battery")}<h3>这段时间没有电量记录</h3></div>`}
            ${points.length===1?note("刚刚收到第一个读数。获得更多采样后会显示曲线。"):""}
        </section>
        ${note(prefs.track?"绿色点表示正在充电。应用运行时每 5 分钟留存一次读数，电量或充电状态变化时立即记录。超过 15 分钟的空档不连线。":"本机电量记录已暂停。")}
        ${events.length?`<h3>充电与低电量记录</h3><section class="sheet events">${events.slice(-12).reverse().map(p=>`<div class="row"><span>${dateLabel(p.time)}</span><span class="spacer"></span>${p.critical?"低电量 · ":""}${p.charging?"充电中":"未充电"}　${p.level}%</div>`).join("")}</section>`:""}
    </div>`;
}

function systemOptions(){
    const {login,menuBar,dock}=systemState;
    const loginText={
        on:"已加入 macOS 登录项，下次登录时会在后台启动。",
        off:"使用 macOS 登录项。建议先把应用放入「应用程序」文件夹。",
        approval:"已申请注册，请在系统设置的「登录项与扩展」中允许 Alienware Command Center。",
        unsupported:"设置登录启动需要 macOS 13 或更高版本。",
        unknown:"请在系统设置中核对登录项状态。"
    };
    const toggle=(id,label,on,off)=>`<label class="system-toggle">${label}
        <input type="checkbox" role="switch" id="${id}"${checked(on)}${disabled(off)}></label>`;
    return `<div class="system-entry">
        ${toggle("login","登录时自动启动",login==="on"||login==="approval",["unsupported","unknown"].includes(login))}
        <div class="row">${note(loginText[login],login==="approval")}
        ${login!=="unsupported"?action("loginSettings","管理登录项…","","settings-link"):""}</div></div>
        <div class="system-entry">
        ${toggle("menuBar","在菜单栏显示图标",menuBar,!dock)}
        ${toggle("dock","在程序坞显示图标",dock,!menuBar)}
        ${note("保留一个入口即可随时打开控制中心。关闭窗口后应用继续运行，按 ⌘ Q 可退出。")}</div>`;
}

function optionsPage(){
    return `<div class="wide narrow"><div class="row page-title"><h2>应用偏好设置</h2></div>
        <section class="sheet options" id="systemOptions">${systemOptions()}</section>
        <section class="sheet options">
        <div class="row"><span>界面外观</span><span class="spacer"></span>${select("theme","界面外观",[["dark","深色"],["light","浅色"],["system","跟随 macOS"]],prefs.theme)}</div>
        ${check("motion","播放灯光预览动画",prefs.motion)}
        ${note("开启 macOS 的「减弱动态效果」时，灯效会显示为静态颜色。")}
        ${check("hud","应用在后台时显示 DPI 和充电状态提醒",prefs.hud)}
        ${check("track","在本机保留 30 天电量记录",prefs.track)}
        <div class="row"><small>${prefs.history.length} 个采样点</small><span class="spacer"></span>${action("clearHistory","清除记录","trash","outlined",!prefs.history.length)}</div>
        </section>
        <h3>连接与保存</h3>
        ${note("连接、唤醒和刷新只读取设备。灯光、按键、宏和 DPI 分别保存。应用退出时停止读取，不安装后台服务。")}
        ${note("电量记录和本地预设仅保存在这台 Mac。按住 ⌥ 点击已收藏的颜色可以移除它。")}
    </div>`;
}

function aboutPage(){
    return `<div class="wide narrow"><div class="row page-title"><h2>使用帮助</h2><span class="spacer"></span>Alienware Command Center</div>
        <section class="sheet help">
        ${note("macOS 版由白云开发和维护，适用于 Alienware AW610M。此应用非 Dell 官方产品。")}
        <h3>灯光与调色</h3>
        ${note("在底部选择灯区，拖动色轮调色相和饱和度，沿外圈右侧调整明度。色块、RGB 和 HEX 保持同步。灯区亮度独立调节。选择全部区域时，只统一你改过的参数。")}
        <h3>按键与宏</h3>
        ${note("选择实体按键后可直接绑定，也可编辑 10 个板载宏槽。按键序列支持 cmd+c、option+left、hello、delay:100。媒体键和自定义组合键通过宏槽保存。")}
        <h3>连接与诊断</h3>
        ${note("优先使用 USB 直连。只有无线接收器返回电量，休眠时移动鼠标即可唤醒。若无法读取，退出其他鼠标控制工具，再重新读取。")}
        <h3>鼠标测试</h3>
        ${note("点击「开始测试」后，按键、滚轮、轨迹和回报率会同时记录。将指针移到图表或鼠标图上进行操作，按 Esc 可提前结束。切换页面或窗口会停止测试。仅在本次运行中保留结果。")}
        ${note("测试使用这只鼠标的输入报告，可能需要在「系统设置 → 隐私与安全性 → 输入监控」中允许本应用。")}
        <h3>快捷键</h3>
        ${details([["重新读取","⌘ R"],["保存当前页","⌘ S"],["撤销 / 重做调色","⌘ Z / ⇧ ⌘ Z"],["返回","⌘ ["]])}
        </section></div>`;
}

Object.assign(handlers,{
    loginSettings:()=>native("loginSettings"),
    savePreset,lighting:()=>go("fx","light"),openDpi:()=>go("fx","settings","dpi"),openKeys:()=>go("fx","keys"),
    loadPreset:el=>loadPreset(+el.closest(".preset-entry").dataset.index),
    removePreset:el=>{
        const index=+el.closest(".preset-entry").dataset.index;
        modal("删除本地预设",note("将删除「"+prefs.presets[index].name+"」，鼠标配置保持不变。"),"删除",()=>{
            prefs.presets.splice(index,1);store();renderPage();
        });
    },
    import:()=>native("import"),export:()=>native("export",{value:JSON.stringify({format:"AW610M/2",presets:prefs.presets},null,2)}),
    period:el=>{ui.hours=+el.dataset.hours;renderPage();},
    clearHistory:()=>modal("清除电量记录",note("将删除这台 Mac 上的全部电量采样，此操作无法撤销。"),"清除",()=>{
        prefs.history=[];store();renderPage();
    })
});
for (const key of ["login","menuBar","dock"]) changes[key]=el=>{
    el.disabled=true;
    native("system",{key,enabled:el.checked});
};
changes.preset=el=>loadPreset(+el.value);
changes.theme=el=>{prefs.theme=el.value;store();render();};
for (const key of ["motion","hud","track"]) changes[key]=el=>{prefs[key]=el.checked;store();};
