const testTabs={buttons:"按键",wheel:"滚轮",motion:"移动轨迹",rate:"回报率"};
const testTimes=[10,30,60].map(s=>[s,s+" 秒"]);
const physicalButtons=keys.slice(0,5);

function newTest(duration,threshold){
    return {duration,threshold,running:false,last:null,trace:[[0,0]],rates:[],scroll:[],
        shifts:[0,0],flash:Array(7).fill(0)};
}

let measure=newTest(ui.seconds);

function performancePage(){
    return `<section class="test">
        <header class="test-head row">
            <div class="device-icon">${icon("mouse")}</div>
            <div class="device-name"><span>AW610M</span><small>${esc(statusLabel())}</small></div>
            <span class="spacer"></span>
            <label for="testTime">时长</label>${select("testTime","测试时长",testTimes,ui.seconds,measure.running)}
            ${action("resetTest","重置","undo","outlined",measure.running||!measure.last)}
            ${action("toggleTest","开始测试","play","primary",!online())}
        </header>
        <div class="test-body">
            <div class="test-tabs" aria-label="测试项目">${Object.entries(testTabs).map(([id,name])=>
                `<button data-action="testTab" data-test="${id}">${name}</button>`).join("")}
                <span class="spacer"></span><span id="testState" role="status"></span>
                <span id="elapsed"></span></div>
            <div class="test-progress"><i></i></div>
            <section id="testArea"></section>
            <div class="test-hint row">${icon("info")}<span id="testHint"></span></div>
        </div>
    </section>`;
}

function buttonPanel(){
    return `<div class="button-test">
        <div id="testMouse" inert></div>
        <div class="button-data">
            <div class="click-stats">
                <div><span>累计点击</span><strong id="clickTotal"></strong><small>次</small></div>
                <div><span>平均点击速度</span><strong id="clickRate"></strong><small>CPS</small></div>
            </div>
            <table class="click-table">
                <thead><tr><th>按键</th><th>次数</th><th>按住时长</th><th>按下间隔</th><th>短间隔</th></tr></thead>
                <tbody>${physicalButtons.map(([id,label])=>`<tr id="click${id}"><td><b>${id}</b>${label}</td>
                    <td></td><td></td><td></td><td></td></tr>`).join("")}</tbody>
            </table>
            <div class="dpi-test row"><span>DPI 档位</span><strong id="testDpi"></strong>
                <span class="spacer"></span><span>升档 <b id="stepUp"></b></span><span>降档 <b id="stepDown"></b></span></div>
        </div>
    </div>`;
}

const testMetrics={
    wheel:[["向上滚动","格"],["向下滚动","格"],["净滚动量","格"],["换向","次"]],
    motion:[["X 位移",""],["Y 位移",""],["累计路径",""],["移动报告","份"]],
    rate:[["当前回报率","Hz"],["平均回报率","Hz"],["中位间隔","ms"],["P95 间隔","ms"]]
};

function graphPanel(){
    return `<div class="test-graph">
        <div class="metrics">${testMetrics[ui.test].map(([label,unit])=>
            `<div><small>${label}</small><strong></strong><span>${unit}</span></div>`).join("")}</div>
        <div id="plot"></div><div class="row chart-caption"></div>
    </div>`;
}

function renderTest(){
    restoreProduct();
    $$(".test-tabs button").forEach(el=>el.setAttribute("aria-pressed",el.dataset.test===ui.test));
    html("#testArea",ui.test==="buttons"?buttonPanel():graphPanel());
    if (ui.test==="buttons"){
        $("#testMouse").append($("#product"));
        $("#deviceArt").classList.toggle("dark-shell",device.info?.sku===0);
    }
    const area=$("#testArea");
    area.oncontextmenu=event=>event.preventDefault();
    area.onwheel=event=>{if(measure.running)event.preventDefault();};
    updateTestControls();
    updateTest();
}

function updateTestControls(){
    const {running,last}=measure;
    $("#testTime").value=ui.seconds;
    $("#testTime").disabled=running;
    $('[data-action="resetTest"]').disabled=running||!last;
    const toggle=$('[data-action="toggleTest"]');
    toggle.innerHTML=running?icon("close")+"停止测试":icon("play")+(last?"重新测试":"开始测试");
    toggle.disabled=!online();
    toggle.className=running?"outlined":"primary";
    $(".test").classList.toggle("running",running);
    text("#testState",!online()?"等待连接":running?"测试中":last?(last.elapsed>=measure.duration?"测试完成":"已停止"):"准备就绪");
    updateTestHint();
}

function updateTestHint(){
    const {last,threshold,running}=measure;
    const hints={
        buttons:threshold?`同一按键两次按下间隔不超过 ${Math.round(threshold)} ms 计入短间隔。DPI 只记录实际档位变化。`:
            "在鼠标图上依次按下五个按键，观察对应位置。DPI 键只记录实际档位变化。",
        wheel:"向上和向下滚动，观察每段的刻度和换向。方向取自鼠标原始报告，不受 macOS 自然滚动影响。",
        motion:"移动鼠标绘制轨迹。位移和路径使用传感器原始计数，不受系统指针加速影响。",
        rate:"持续快速移动鼠标。只统计非零位移，剔除超过 50 ms 的停顿。中位数和 P95 在结束后计算。"
    };
    let message=hints[ui.test];
    if (!online()) message="请连接并唤醒 AW610M，再开始测试。";
    else if (running) message+="　按 Esc 停止。";
    else if (!last) message="一次测试同时记录四项。"+message;
    else if (!last.count && !last.up && !last.down && !last.clicks.some(Boolean)) message="未收到鼠标输入。请在测试中操作 AW610M，并检查 macOS 的输入监控权限。";
    else if (ui.test==="rate" && !last.mean) message="没有足够的移动报告。请持续移动 AW610M，并检查输入监控权限。";
    text("#testHint",message);
}

function beginMeasurement(message){
    ui.seconds=message.duration;
    measure=newTest(message.duration,message.threshold);
    measure.running=true;
    if (ui.page!=="performance") return native("stop");
    renderTest();
}

function recordSample(sample){
    const last=measure.last;
    measure.last=sample;
    measure.running=!sample.done;
    const now=performance.now();
    for(let i=0;i<5;i++) if(sample.pressed & (1<<i)) measure.flash[i]=now+150;
    measure.trace.push(...sample.trace);
    const end=measure.trace[measure.trace.length-1];
    if (end[0]!==sample.x || end[1]!==sample.y) measure.trace.push([sample.x,sample.y]);
    const up=sample.up-(last?.up??0),down=sample.down-(last?.down??0);
    if (up||down) measure.scroll.push({t:sample.elapsed,up,down});
    measure.rates.push({t:sample.elapsed,n:sample.current,label:sample.current?.toFixed(1)+" Hz"});
    if (ui.page!=="performance") return;
    if (sample.done) updateTestControls();
    updateTest();
}

function testDpi(previous,current){
    if (measure.running) {
        const index=current>previous?0:1;
        measure.shifts[index]++;
        measure.flash[5+index]=performance.now()+180;
    }
    if (ui.test==="buttons") updateButtons();
}

function updateButtons(){
    const {last,running,shifts,flash}=measure;
    const total=last?last.clicks.reduce((a,b)=>a+b):0;
    text("#clickTotal",total);
    text("#clickRate",last?.elapsed?(total/last.elapsed).toFixed(2):"—");
    const ms=value=>value==null?"—":value.toFixed(1)+" ms";
    const now=performance.now();
    keys.forEach(([id],i)=>{
        const lit=running&&(flash[i]>now || (last?.held & (1<<i))!==0);
        $(`#keyHighlights [data-key="${id}"]`).classList.toggle("selected",lit);
        if(i>=5) return;
        const row=$("#click"+id);
        row.classList.toggle("pressed",lit);
        row.classList.toggle("tested",!!last?.clicks[i]);
        const values=[last?.clicks[i]??0,ms(last?.holds[i]),ms(last?.gaps[i]),last?.quick[i]??0];
        values.forEach((value,col)=>row.cells[col+1].textContent=value);
    });
    text("#testDpi",device.info?`第 ${device.info.active+1} 档　${activeDpi(device.info)} DPI`:"—");
    text("#stepUp",shifts[0]);
    text("#stepDown",shifts[1]);
}

function updateTest(){
    const {last,duration,running}=measure;
    const elapsed=last?.elapsed??0;
    text("#elapsed",`${elapsed.toFixed(1)} / ${duration} 秒`);
    $(".test-progress i").style.transform=`scaleX(${elapsed/duration})`;
    if (ui.test==="buttons") return updateButtons();
    const values={
        wheel:[last?.up??0,last?.down??0,last?last.up-last.down:0,last?.turns??0],
        motion:[last?.x??0,last?.y??0,Math.round(last?.distance??0),last?.count??0],
        rate:[running?last?.current?.toFixed():null,last?.mean?.toFixed(),last?.median?.toFixed(2),last?.p95?.toFixed(2)]
    }[ui.test];
    $$(".metrics strong").forEach((el,i)=>el.textContent=values[i]??"—");
    if (ui.test==="wheel") drawScrollPlot();
    if (ui.test==="motion") drawMotion();
    if (ui.test==="rate") drawRate();
}

function timeLabels(){
    return Array.from({length:6},(_,i)=>measure.duration*i/5+" s");
}

function drawScrollPlot(){
    const {last,duration,scroll}=measure;
    const bins=Array.from({length:50},()=>[0,0]);
    for(const sample of scroll){
        const bin=bins[Math.min(49,Math.floor(50*sample.t/duration))];
        bin[0]+=sample.up;
        bin[1]+=sample.down;
    }
    const max=Math.max(1,...bins.flat());
    const bars=bins.map(([a,b],i)=>{
        const x=48+16.6*i;
        return `<rect x="${x}" y="${122-100*a/max}" width="11" height="${100*a/max}" fill="var(--accent)"/>
            <rect x="${x}" y="122" width="11" height="${100*b/max}" fill="var(--sub)"/>`;
    }).join("");
    const times=timeLabels().map((v,i)=>`<text x="${45+i*166}" y="253" text-anchor="middle">${v}</text>`).join("");
    html("#plot",`<svg class="chart" viewBox="0 0 910 266" role="img" aria-label="滚轮每段上下刻度">
        <text x="34" y="26" text-anchor="end">+${max}</text><text x="34" y="126" text-anchor="end">0</text>
        <text x="34" y="226" text-anchor="end">−${max}</text>${times}
        <line x1="45" x2="875" y1="22" y2="22" stroke-dasharray="4 5"/>
        <line x1="45" x2="875" y1="122" y2="122"/>
        <line x1="45" x2="875" y1="222" y2="222" stroke-dasharray="4 5"/>${bars}</svg>`);
    const direction=last?.wheel?`${last.wheel>0?"向上":"向下"} ${Math.abs(last.wheel)} 格`:"—";
    html(".chart-caption",`<span class="legend">向上</span><span class="legend muted">向下</span>
        <span class="spacer"></span>每格 ${duration/50} 秒　·　最近一次　${direction}`);
}

function drawMotion(){
    const points=measure.trace;
    let left=0,top=0,right=0,bottom=0;
    for (const [x,y] of points){
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    const scale=Math.min(800/Math.max(1,right-left),216/Math.max(1,bottom-top));
    const x=455-(left+right)*scale/2,y=133-(top+bottom)*scale/2;
    const [endX,endY]=points[points.length-1];
    html("#plot",`<svg class="chart trail" viewBox="0 0 910 266" role="img" aria-label="AW610M 相对移动轨迹">
        <defs><pattern id="grid" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1" fill="var(--line)"/></pattern></defs>
        <rect width="910" height="266" fill="url(#grid)"/>
        <g transform="translate(${x} ${y}) scale(${scale})"><polyline points="${points.join(" ")}" vector-effect="non-scaling-stroke"/></g>
        <circle cx="${x}" cy="${y}" r="6" fill="none" stroke="var(--sub)" stroke-width="1.5"/>
        <circle cx="${x+endX*scale}" cy="${y+endY*scale}" r="3.5" fill="var(--accent)"/></svg>`);
    html(".chart-caption",`<span class="legend hollow">起点</span><span class="legend">当前位置</span>
        <span class="spacer"></span>等比缩放　·　原始计数`);
}

function drawRate(){
    const {rates,duration,last}=measure;
    const max=Math.max(1250,Math.ceil(Math.max(0,...rates.map(p=>p.n??0))/250)*250);
    html("#plot",chart(rates,max,0,duration,timeLabels(),Infinity,5));
    html(".chart-caption",`<span>移动报告　${last?.count??0} 份</span><span class="spacer"></span>
        配置　${device.info?rateText(device.info.rate):"—"}　·　系统报告周期　${hid.interval?hid.interval+" μs":"—"}`);
}

Object.assign(handlers,{
    testTab:el=>{
        if(ui.test===el.dataset.test) return;
        ui.test=el.dataset.test;
        renderTest();
    },
    toggleTest:el=>{
        el.disabled=true;
        if (measure.running) native("stop");
        else native("test",{duration:ui.seconds});
    },
    resetTest:()=>{
        measure=newTest(ui.seconds);
        renderTest();
    }
});
changes.testTime=el=>{
    ui.seconds=+el.value;
    if (!measure.last) {measure.duration=ui.seconds;updateTest();}
};
