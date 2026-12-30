const dirtyDpi=()=>!!dpi && !!device.info && (dpi.active!==device.info.active||!same(dpi.dpi,device.info.dpi));
const dirtySensor=()=>!!sensor && !!device.info && (sensor.lod!==device.info.lod || sensor.rate!==device.info.rate);
const skuName=info=>info?.sku===0?"深灰色":info?.sku===1?"月球白":info?.sku!=null?"SKU 0x"+byte(info.sku):"未提供";
const calibrationText=()=>device.calibration==null?"不可用":calibrations[device.calibration]??"状态 0x"+byte(device.calibration);
const isCalibrating=()=>device.calibration===1;

function renderSettings(){
    const kind=ui.setting;
    const view={sensor:controlPanel,dpi:dpiPanel,calibration:calibrationPanel,battery:batteryPanel,info:infoPanel};
    const preset=["dpi","sensor"].includes(kind)&&device.info ? presetLine(kind) :
        `<div class="preset"><span>当前设备</span><span class="readonly">AW610M</span></div>`;
    html("#footer","");
    html("#panel",`<div class="inner settings-panel">${preset}
        <div class="segments settings-tabs">${Object.entries(settings).map(([id,name])=>
            `<button data-setting="${id}" class="${active(id===kind)}" aria-pressed="${id===kind}">${name}</button>`).join("")}
        </div><div class="config">${view[kind]()}</div></div>`);
    if (kind==="dpi" && dpi&&device.info) syncDpi();
    if (!$("#footer").children.length) html("#footer",`<span class="spacer"></span>`+action("refresh","重新读取","refresh","",busy));
}

function dpiPanel(){
    if (!dpi||!device.info) return unavailable("info");
    return `<div class="dpi-bank">${dpi.dpi.map((value,i)=>`<div class="dpi-item">
        <button data-action="selectDpi" data-index="${i}" aria-label="使用第 ${i+1} 档">${icon("check")}<span>DPI ${i+1}</span></button>
        <div class="vertical"><input type="range" id="range${i}" min="100" max="16000" step="100" value="${value}" aria-label="第 ${i+1} 档 DPI"></div>
        ${numeric("dpi"+i,"第 "+(i+1)+" 档 DPI 数值",value,100,16000,100)}</div>`).join("")}</div>
        <div class="dpi-readout"><span>选中档位</span><strong id="dpiValue"></strong></div>
        ${note("点击档位名称切换当前档，拖动滑杆或输入数值修改。范围为 100 至 16000 DPI，每次调整 100。")}
        <div class="dpi-hint" id="dpiHint" hidden>${note("请使用 100 至 16000 之间的 100 倍数。",true)}</div>`;
}

function syncDpi(changed){
    let invalid=false;
    $$(".dpi-item").forEach((item,i)=>{
        item.classList.toggle("selected",i===dpi.active);
        item.querySelector("button").setAttribute("aria-pressed",i===dpi.active);
        const value=dpi.dpi[i],slider=$("#range"+i),entry=$("#dpi"+i);
        slider.value=value;
        slider.style.setProperty("--fill",100*(value-100)/15900+"%");
        if (changed===slider) entry.value=value;
        invalid ||= !entry.value||!entry.validity.valid;
    });
    $("#dpiHint").hidden=!invalid;
    text("#dpiValue",`${dpi.active+1}　·　${activeDpi(dpi)} DPI`);
    const can=dirtyDpi()&&!invalid;
    renderFooter("保存 DPI",can,action("temporaryDpi","临时应用","","",!writable()||!can));
}

function controlPanel(){
    if (!sensor||!device.info) return unavailable("info");
    const rates=[0,1,2,3].map(id=>[id,rateText(id)]);
    const levels=lodValues.map(id=>[id,lodText(id)]);
    if (sensor.rate>3) rates.push([sensor.rate,rateText(sensor.rate),true]);
    if (!lodValues.includes(sensor.lod)) levels.push([sensor.lod,lodText(sensor.lod),true]);
    renderFooter("保存控制",dirtySensor());
    return `<h3>回报率</h3>
        ${select("rate","回报率",rates,sensor.rate)}
        ${note("频率按驱动的报告周期换算。实际频率可在鼠标测试页测量。")}
        ${action("testRate","测试回报率","performance","outlined")}
        <h3>抬升高度（LOD）</h3>
        ${select("lod","抬升高度",levels,sensor.lod)}
        ${note("对应 AWCC 的高度设置。设备当前原始值为 "+device.info.lod+"。")}
        ${details([["Sensor Snap 原始值","0x"+byte(device.info.snap)],["macOS 报告间隔",hid.interval?hid.interval+" μs":null]])}`;
}

function calibrationPanel(){
    const running=isCalibrating();
    return `<h3>表面校准</h3>
        ${details([["当前状态",calibrationText()],["抬升高度",device.info?lodText(device.info.lod):null]])}
        ${device.errors.calibration?note(device.errors.calibration,true):""}
        ${note("把鼠标放在常用的平整表面上，校准期间保持静止。校准将改变传感器对当前表面的适应参数。")}
        ${action("calibrate",running?"校准中…":"开始校准","performance","outlined",running||busy||device.calibration==null)}`;
}

function batteryPanel(){
    const b=device.battery;
    const status=wireless() ? b?b.charging?"充电中":"未充电":"暂不可用":"有线模式不提供电量";
    return `<h3>电池状态</h3>
        <div class="battery-large">${b?b.level+"<small>%</small>":"—"}</div>
        ${details([["充电状态",status],["低电标志",b?b.critical?"低电量":"正常":null],
            ["电量限制字段",b?"0x"+byte(b.limit):null],["无线连接",wireless()?"已连接":"未使用接收器"]])}
        ${device.errors.battery?note(device.errors.battery,true):""}
        ${action("batteryHistory","查看电量曲线","battery","outlined")}`;
}

function infoRows(){
    const i=device.info,ep=device.endpoint;
    const rows=[["设备",ep?.product],["厂商",ep?.manufacturer],["连接方式",statusLabel()],["机身颜色",skuName(i)]];
    if (i) rows.push(["鼠标固件",i.firmware],["接收器固件",wireless()?i.receiver:"未使用"],["板载配置编号",i.profile],
        ["当前 DPI",`第 ${i.active+1} 档 · ${activeDpi(i)}`],["五档 DPI",i.dpi.join(" / ")],["回报率配置",rateText(i.rate)],
        ["抬升高度",lodText(i.lod)+" · 原始值 "+i.lod],["Sensor Snap 原始值","0x"+byte(i.snap)],["校准状态",calibrationText()]);
    if (ep) rows.push(["VID / PID","0461 / "+hidHex(ep.pid)],["USB 版本字段","0x"+hidHex(ep.release)],
        ["USB 位置 ID",ep.location==null?null:"0x"+ep.location.toString(16).padStart(8,"0").toUpperCase()],
        ["控制接口",ep.interface<0?"厂商自定义":"接口 "+ep.interface],
        ["使用页 / 用途","FF00 / 0001"],["控制报告","64 字节（输入 / 输出）"],
        ["移动报告",hid.size?hid.size+" 字节":null],["系统报告间隔",hid.interval?hid.interval+" μs":null]);
    return rows;
}

function lightTable(){
    if (!device.lighting) return note(device.errors.lighting||"没有灯光读数");
    return device.lighting.map((z,i)=>`<div class="light-row">
        <div class="row"><strong>${i?zoneNames[i]:"整体记录"}</strong><span class="spacer"></span>${effectName(z.mode)} · ${z.brightness}% · 速度 ${z.tempo}</div>
        <div class="row">${z.colors.map(c=>`<code><i style="background:#${hex(c)}"></i>#${hex(c)}</code>`).join("")}</div>
    </div>`).join("");
}

function infoPanel(){
    return `<div class="row identity"><img src="${device.info?.sku===0?"asset:top_thumb.png":"asset:top_white_thumb.png"}" alt=""><h3>AW610M</h3><span class="spacer"></span>${tool("copyInfo","复制设备信息","copy")}</div>
        ${details(infoRows())}
        <h3>灯光回读</h3>${lightTable()}
        <h3>板载按键与宏</h3>
        ${device.buttons?details(keys.map(([n,name])=>[name,bindingLabel(n)+" · 0x"+byte(device.buttons[n-1])])):note(device.errors.buttons,true)}
        ${details([["已用宏槽",usedSlots()+" / 10"],["读取失败",device.slots.filter(s=>!s).length]])}
        ${device.buttons?`<details class="raw"><summary>查看全部 30 个映射字节</summary><code>${raw(device.buttons)}</code></details>`:""}
        <details class="raw"><summary>查看最近一次 HID 回读</summary>
            ${note("按查询显示原始应答，省略报告 ID。只读，不包含宏内容。")}
            ${Object.entries(reports).map(([name,data])=>`<h3>${name}</h3><code>${raw(data)}</code>`).join("")}
        </details>`;
}

function saveDpi(persist){
    if (!dirtyDpi() || !$("#dpiHint").hidden) return;
    apply({kind:"dpi",active:dpi.active,dpi:dpi.dpi.slice(),persist},persist?"已保存并核对五档 DPI":"已临时应用并核对 DPI");
}

function saveSettings(){
    if (ui.setting==="dpi") return saveDpi(true);
    if (ui.setting!=="sensor"||!dirtySensor()) return;
    const change={kind:"sensor"};
    if (sensor.rate!==device.info.rate) change.rate=sensor.rate;
    if (sensor.lod!==device.info.lod) change.lod=sensor.lod;
    apply(change,"已核对鼠标控制参数");
}

Object.assign(handlers,{
    selectDpi:el=>{dpi.active=+el.dataset.index;ui.preset=null;syncDpi();},
    temporaryDpi:()=>saveDpi(false),
    testRate:()=>{ui.test="rate";go("performance");},batteryHistory:()=>go("battery"),
    calibrate:()=>modal("开始表面校准",note("请将鼠标平放并保持静止。校准由鼠标固件执行，完成前请勿拔出鼠标或接收器。"),
        "开始校准",()=>apply({kind:"calibrate"},"已发送校准指令，请查看当前状态")),
    copyInfo:()=>{
        const lines=infoRows().map(([key,value])=>key+"　"+(value??"—"));
        if (device.lighting) device.lighting.forEach((l,i)=>lines.push((i?zoneNames[i]:"整体记录")+"　"+effectName(l.mode)+" · "+l.brightness+"% · "+l.tempo+"　"+l.colors.map(c=>"#"+hex(c)).join(" ")));
        native("copy",{value:lines.join("\n")});
        toast("已复制设备信息");
    }
});
for (let i=0;i<5;i++){
    inputs["range"+i]=inputs["dpi"+i]=el=>{
        if (el.value && el.validity.valid) dpi.dpi[i]=+el.value;
        ui.preset=null;
        syncDpi(el);
    };
}
for (const id of ["rate","lod"]) changes[id]=el=>{sensor[id]=+el.value;ui.preset=null;renderPanel();};
