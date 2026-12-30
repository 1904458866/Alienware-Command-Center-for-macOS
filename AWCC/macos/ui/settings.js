const dirtyDpi=()=>!!dpi && !!device.info && !same(dpi,dpiValues());
const dirtySensor=()=>!!sensor && !!device.info && !same(sensor,sensorValues());
const dirtyPower=()=>!!power && !!device.info && !same(power,powerValues());
const skuName=info=>info?.sku===0?tr("深灰色"):info?.sku===1?tr("月球白"):info?.sku!=null?"SKU 0x"+byte(info.sku):tr("未提供");
const calibrationText=()=>device.calibration==null?tr("不可用"):calibrations[device.calibration]??tr("状态 0x")+byte(device.calibration);
const isCalibrating=()=>device.calibration===1;

function renderSettings(){
    const kind=ui.setting;
    const view={sensor:controlPanel,dpi:dpiPanel,calibration:calibrationPanel,battery:batteryPanel,info:infoPanel};
    const preset=["dpi","sensor"].includes(kind)&&device.info ? presetLine(kind) :
        `<div class="preset"><span>${tr("当前设备")}</span><span class="readonly">${modelName()}</span></div>`;
    html("#footer","");
    html("#panel",`<div class="inner settings-panel">${preset}
        <div class="segments settings-tabs">${Object.entries(settings).filter(([id])=>(id!=="calibration"||hasCalibration()) && (id!=="battery"||hasBattery())).map(([id,name])=>
            `<button data-setting="${id}" class="${active(id===kind)}" aria-pressed="${id===kind}">${name}</button>`).join("")}
        </div><div class="config">${view[kind]()}</div></div>`);
    if (kind==="dpi" && dpi&&device.info) syncDpi();
    if (!$("#footer").children.length) html("#footer",`<span class="spacer"></span>`+action("refresh",tr("重新读取"),"refresh","",busy));
}

function dpiPanel(){
    if (!dpi||!device.info) return unavailable("info");
    const max=model.maxDpi;
    return `<div class="dpi-bank${dpi.rates?" per-stage":""}">${dpi.dpi.map((value,i)=>`<div class="dpi-item">
        <button data-action="selectDpi" data-index="${i}" aria-label="${tr("使用第 {0} 档",i+1)}">${icon("check")}<span>DPI ${i+1}</span></button>
        <div class="vertical"><input type="range" id="range${i}" min="${i?0:100}" max="${max}" step="100" value="${value}" aria-label="${tr("第 {0} 档 DPI",i+1)}"></div>
        ${numeric("dpi"+i,tr("第 {0} 档 DPI 数值",i+1),value,i?0:100,max,100)}</div>`).join("")}</div>
        <div class="dpi-readout"><span>${tr("选中档位")}</span><strong id="dpiValue"></strong></div>
        ${dpi.rates?`<label for="stageRate">${tr("所选档位回报率")}</label>${select("stageRate",tr("所选档位回报率"),rateCodes().map(id=>[id,rateText(id)]),dpi.rates[dpi.active])}`:""}
        ${note(tr("点击档位名称切换当前档，范围为 100 至 {0} DPI，步进 100。首档和当前档以外的档位可设为 0 停用。",max))}
        <div class="dpi-hint" id="dpiHint" hidden>${note(tr("请核对数值范围，当前档位不能停用。"),true)}</div>`;
}

function syncDpi(changed){
    let invalid=activeDpi(dpi)===0;
    $$(".dpi-item").forEach((item,i)=>{
        item.classList.toggle("selected",i===dpi.active);
        const value=dpi.dpi[i],slider=$("#range"+i),entry=$("#dpi"+i);
        const button=item.querySelector("button");
        button.setAttribute("aria-pressed",i===dpi.active);
        button.disabled=value===0;
        slider.value=value;
        slider.style.setProperty("--fill",100*(value-slider.min)/(slider.max-slider.min)+"%");
        if (changed===slider) entry.value=value;
        invalid ||= !entry.value||!entry.validity.valid;
    });
    if (dpi.rates) {
        $("#stageRate").value=dpi.rates[dpi.active];
        invalid ||= dpi.rates.some(v=>!rateCodes().includes(v));
    }
    $("#dpiHint").hidden=!invalid;
    text("#dpiValue",`${dpi.active+1}　·　${activeDpi(dpi)} DPI`);
    const can=dirtyDpi()&&!invalid;
    renderFooter(tr("保存 DPI"),can,action("temporaryDpi",tr("临时应用"),"","",!writable()||!can));
}

function controlPanel(){
    if (!sensor||!device.info) return unavailable("info");
    const rates=rateCodes().map(id=>[id,rateText(id)]);
    const levels=model.lod.map(id=>[id,lodText(id)]);
    if (!isPro(model)&&!rateCodes().includes(sensor.rate)) rates.push([sensor.rate,rateText(sensor.rate),true]);
    if (hasCalibration()&&!model.lod.includes(sensor.lod)) levels.push([sensor.lod,lodText(sensor.lod),true]);
    renderFooter(tr("保存控制"),dirtySensor());
    return `<h3>${tr("回报率")}</h3>
        ${isPro(model)?details([[tr("当前档位"),rateText(device.info.rate)]])+action("openDpi",tr("按 DPI 档位调整回报率"),"tune","outlined"):
            select("rate",tr("回报率"),rates,sensor.rate)+note(tr("频率按驱动的报告周期换算。实际频率可在鼠标测试页测量。"))}
        ${action("testRate",tr("测试回报率"),"performance","outlined")}
        ${hasCalibration()?`<h3>${tr("抬升高度（LOD）")}</h3>
        ${select("lod",tr("抬升高度"),levels,sensor.lod)}
        ${note(tr("对应 AWCC 的高度设置。设备当前原始值为 {0}。",device.info.lod))}`:""}
        ${details([[tr("Sensor Snap 原始值"),"0x"+byte(device.info.snap)],[tr("macOS 报告间隔"),hid.interval?hid.interval+" μs":null]])}`;
}

function calibrationPanel(){
    const running=isCalibrating();
    return `<h3>${tr("表面校准")}</h3>
        ${details([[tr("当前状态"),calibrationText()],[tr("抬升高度"),device.info?lodText(device.info.lod):null]])}
        ${device.errors.calibration?note(errorText(device.errors.calibration),true):""}
        ${note(tr("把鼠标放在常用的平整表面上，校准期间保持静止。校准将改变传感器对当前表面的适应参数。"))}
        ${action("calibrate",running?tr("校准中…"):tr("开始校准"),"performance","outlined",running||busy||device.calibration==null)}`;
}

function batteryPanel(){
    const b=device.battery;
    const status=b?b.quick?tr("快速充电"):b.charging?tr("充电中"):tr("未充电"):tr("暂不可用");
    if (power && (power.endurance!=null || power.motion!=null)) renderFooter(tr("保存节能设置"),dirtyPower());
    return `<h3>${tr("电池状态")}</h3>
        <div class="battery-large">${b?b.level+"<small>%</small>":"—"}</div>
        ${details([[tr("充电状态"),status],[tr("低电标志"),b?b.critical?tr("低电量"):tr("正常"):null],
            [tr("电量限制字段"),b?"0x"+byte(b.limit):null],[tr("连接方式"),statusLabel()]])}
        ${device.errors.battery?note(errorText(device.errors.battery),true):""}
        ${power?.endurance!=null?check("endurance",tr("自动续航模式"),power.endurance):""}
        ${power?.motion!=null?check("motionDetect",hasLighting()?tr("灯光节能"):tr("运动检测"),power.motion):""}
        ${action("batteryHistory",tr("查看电量曲线"),"battery","outlined")}`;
}

function infoRows(){
    const i=device.info,ep=device.endpoint;
    const rows=[[tr("型号"),modelName()],[tr("设备"),ep?.product],[tr("厂商"),ep?.manufacturer],[tr("连接方式"),statusLabel()],[tr("机身颜色"),skuName(i)]];
    if (i) rows.push([tr("鼠标固件"),i.firmware],[tr("接收器固件"),wireless()?i.receiver:tr("未使用")],[tr("板载配置编号"),i.profile],
        [tr("当前 DPI"),dpiLabel(i)],[tr("{0} 档 DPI",i.dpi.length),i.dpi.map(v=>v||tr("停用")).join(" / ")],[tr("回报率配置"),rateText(i.rate)],
        [tr("Sensor Snap 原始值"),"0x"+byte(i.snap)]);
    if (i?.rates) rows.push([tr("各档回报率"),i.rates.map(v=>rateText(v)).join(" / ")]);
    if (i && hasCalibration()) rows.push([tr("抬升高度"),lodText(i.lod)+tr(" · 原始值 ")+i.lod],[tr("校准状态"),calibrationText()]);
    if (ep) rows.push(["VID / PID",hidHex(model.vid)+" / "+hidHex(ep.pid)],[tr("USB 版本字段"),"0x"+hidHex(ep.release)],
        [tr("USB 位置 ID"),ep.location==null?null:"0x"+ep.location.toString(16).padStart(8,"0").toUpperCase()],
        [tr("控制接口"),ep.interface<0?tr("厂商自定义"):tr("接口 ")+ep.interface],
        [tr("使用页 / 用途"),"FF00 / 0001"],[tr("控制报告"),tr("64 字节（输入 / 输出）")],
        [tr("移动报告"),hid.size?hid.size+tr(" 字节"):null],[tr("系统报告间隔"),hid.interval?hid.interval+" μs":null]);
    return rows;
}

const lightRecordName=i=>model.zones.length===1?zoneNames[1]:i?zoneNames[i]:tr("整体记录");

function lightTable(){
    if (!device.lighting) return note(errorText(device.errors.lighting)||tr("没有灯光读数"));
    return device.lighting.map((z,i)=>`<div class="light-row">
        <div class="row"><strong>${lightRecordName(i)}</strong><span class="spacer"></span>${effectName(z.mode)} · ${z.brightness}${tr("% · 速度 ")}${z.tempo}</div>
        <div class="row">${z.colors.map(c=>`<code><i style="background:#${hex(c)}"></i>#${hex(c)}</code>`).join("")}</div>
    </div>`).join("");
}

function infoPanel(){
    const white=device.info?.sku===1;
    const artwork=art.get(model.name);
    const thumb=isPro(model)?artwork.querySelector(".view-top .shell-"+(white?"white":"dark")).getAttribute("href"):
        artwork.querySelector(white&&model.receiver&&model.wired?".thumb_white":".thumb").getAttribute("src");
    return `<div class="row identity"><img src="${thumb}" alt=""><h3>${modelName()}</h3><span class="spacer"></span>${tool("copyInfo",tr("复制设备信息"),"copy")}</div>
        ${details(infoRows())}
        ${hasLighting()?`<h3>${tr("灯光回读")}</h3>`+lightTable():""}
        <h3>${tr("板载按键与宏")}</h3>
        ${device.buttons?details(keys.map(([n,name])=>[name,bindingLabel(n)+" · 0x"+byte(device.buttons[n-1])])):note(errorText(device.errors.buttons),true)}
        ${details([[tr("已用宏槽"),usedSlots()+" / "+model.slots],[tr("读取失败"),device.slots.filter(s=>!s).length]])}
        ${device.buttons?`<details class="raw"><summary>${tr("查看全部 30 个映射字节")}</summary><code>${raw(device.buttons)}</code></details>`:""}
        <details class="raw"><summary>${tr("查看最近一次 HID 回读")}</summary>
            ${note(tr("按查询显示原始应答，省略报告 ID。只读，不包含宏内容。"))}
            ${Object.entries(reports).map(([name,data])=>`<h3>${name}</h3><code>${raw(data)}</code>`).join("")}
        </details>`;
}

function saveDpi(persist){
    if (!dirtyDpi() || !$("#dpiHint").hidden) return;
    apply({kind:"dpi",...dpi,persist},persist?tr("已保存并核对 DPI"):tr("已临时应用并核对 DPI"));
}

function saveSettings(){
    if (ui.setting==="dpi") return saveDpi(true);
    if (ui.setting==="battery" && dirtyPower()) {
        const change={kind:"power"};
        if (power.endurance!==device.info.endurance) change.endurance=power.endurance;
        if (power.motion!==device.info.motion) change.motion=power.motion;
        return apply(change,tr("已保存并核对节能设置"));
    }
    if (ui.setting!=="sensor"||!dirtySensor()) return;
    const change={kind:"sensor"};
    if (sensor.rate!=null && sensor.rate!==device.info.rate) change.rate=sensor.rate;
    if (sensor.lod!=null && sensor.lod!==device.info.lod) change.lod=sensor.lod;
    apply(change,tr("已核对鼠标控制参数"));
}

Object.assign(handlers,{
    selectDpi:el=>{dpi.active=+el.dataset.index;ui.preset=null;syncDpi();},
    temporaryDpi:()=>saveDpi(false),
    testRate:()=>{ui.test="rate";go("performance");},batteryHistory:()=>go("battery"),
    calibrate:()=>modal(tr("开始表面校准"),note(tr("请将鼠标平放并保持静止。校准由鼠标固件执行，完成前请勿拔出鼠标或接收器。")),
        tr("开始校准"),()=>apply({kind:"calibrate"},tr("已发送校准指令，请查看当前状态"))),
    copyInfo:()=>{
        const lines=infoRows().map(([key,value])=>key+"　"+(value??"—"));
        if (device.lighting) device.lighting.forEach((l,i)=>lines.push(lightRecordName(i)+"　"+effectName(l.mode)+" · "+l.brightness+"% · "+l.tempo+"　"+l.colors.map(c=>"#"+hex(c)).join(" ")));
        native("copy",{value:lines.join("\n")});
        toast(tr("已复制设备信息"));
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
changes.stageRate=el=>{dpi.rates[dpi.active]=+el.value;ui.preset=null;syncDpi();};
changes.endurance=el=>{power.endurance=el.checked;renderPanel();};
changes.motionDetect=el=>{power.motion=el.checked;renderPanel();};
