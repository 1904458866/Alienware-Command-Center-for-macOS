let undo=[],redo=[],heldHue,dragOrigin;
const lightIds=()=>ui.zone===0 ? lights.map((_,i)=>i) : [ui.zone-1];
const light=()=>lights[lightIds()[0]];
const rgb=()=>light().colors[ui.color];
const dirtyLight=()=>!!lights && !!device.lighting && !same(lights,lightValues());
function colorsFor(mode){
    if (model.maxMode===6&&[2,3,5].includes(mode)) return 3;
    return mode===3?2:[1,2,5].includes(mode)?1:0;
}
const hasSpeed=mode=>[2,3,4,5,6].includes(mode);
const mixed=()=>ui.zone===0 && lights.some(z=>!same(z,lights[0]));

function resetLighting() {
    ui.color=0;
    heldHue=null;
    dragOrigin=null;
    undo=[];
    redo=[];
}

function selectZone(id){
    ui.zone=id;
    ui.color=0;
    heldHue=null;
    renderPanel();
}

function checkpoint(previous){
    if (same(previous,lights)) return;
    undo.push(previous);
    if (undo.length>60) undo.shift();
    redo=[];
    ui.preset=null;
}

function historyStep(direction){
    const from=direction<0 ? undo : redo;
    if (!from.length || busy) return;
    (direction<0 ? redo : undo).push(lights);
    lights=from.pop();
    heldHue=null;
    ui.color=0;
    renderPanel();
}

function editLight(change,full=false){
    const before=dragOrigin||copy(lights);
    lightIds().forEach(index=>change(lights[index]));
    if (!dragOrigin) checkpoint(before);
    if (full) renderPanel();
    else syncPalette();
}

function changeEffect(mode) {
    heldHue=null;
    ui.color=0;
    if (mode===6) {
        const before=copy(lights);
        const wave=copy(light());
        wave.mode=6;
        lights=lights.map(()=>copy(wave));
        checkpoint(before);
        renderPanel();
        return;
    }
    editLight(z=>{z.mode=mode;},true);
}

function chooseRgb(value,preserve=false) {
    if (!preserve) heldHue=null;
    editLight(z=>{z.colors[ui.color]=value.slice();});
}

function rememberColors(change){
    const values=change.zones.flatMap(z=>z.light.colors.slice(0,colorsFor(z.light.mode)).map(hex));
    prefs.recent=[...new Set([...values,...prefs.recent])].slice(0,12);
    store();
}

function renderZones() {
    if (lights.length===1) return;
    html("#stageBottom",`<div class="zones zones-${lights.length}">${zoneNames.map((name,id)=>
        `<button data-zone="${id}" class="zone${active(ui.zone===id)}" aria-pressed="${ui.zone===id}">
            <span class="tick">${icon("check")}</span>${id?`<b>${id}</b>`:""}${name}<i id="zone${id}"></i></button>`).join("")}</div>`);
}

function colorBank(){
    const saved=ui.bank==="favorites";
    const bank=saved ? prefs.favorites : prefs.recent;
    return field(`<button data-action="favorites" class="${active(saved)}">${tr("我的颜色")}</button><span class="legend-sep"></span><button data-action="recent" class="${active(!saved)}">${tr("最近使用")}</button>`,
        `<div class="swatches">${Array.from({length:12},(_,i)=>{
            const c=bank[i];
            const title=c?"#"+c+(saved?tr(" · 按住 ⌥ 点击移除"):""):saved?tr("收藏当前颜色"):tr("暂无记录");
            return `<button class="swatch${c?"":" add"}" aria-label="${title}" title="${title}" data-action="bank" data-index="${i}"
                ${c?`style="background:#${c}"`:""}${disabled(!c&&!saved)}>${!c&&saved?icon("plus"):""}</button>`;
        }).join("")}</div>`,"bank");
}

function palette(){
    const count=colorsFor(light().mode);
    return `<div class="palette">
        <div class="wheel-wrap">
            <svg viewBox="0 -2 134 134" class="orbit" aria-hidden="true"><use href="#icon-orbit" width="176" height="130"/></svg>
            <div id="wheel" tabindex="0" role="slider" aria-label="${tr("色轮，左右调节色相，上下调节饱和度")}" title="${tr("拖动调整色相和饱和度 · 方向键精调")}" aria-valuemin="0" aria-valuemax="360"><canvas width="420" height="420"></canvas><i></i></div>
            <div id="valueArc" role="slider" tabindex="0" aria-label="${tr("颜色明度")}" title="${tr("沿右侧圆弧拖动调整明度")}" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        </div>
        <div class="channels">${["R","G","B"].map((label,i)=>`<div class="channel">
            <label for="rgb${i}">${label}</label>${numeric("rgb"+i,label,rgb()[i],0,255)}
            <div class="steps">${[1,-1].map(delta=>`<button data-action="stepRgb" data-index="${i}" data-delta="${delta}" aria-label="${delta>0?tr("增加"):tr("减少")} ${label}">${icon("triangle")}</button>`).join("")}</div>
        </div>`).join("")}</div>
        <div class="color-stops">${Array.from({length:count},(_,i)=>`<button data-action="stopColor" data-index="${i}" class="stop${active(ui.color===i)}" aria-pressed="${ui.color===i}" title="${i===2?tr("第三色是否生效取决于固件"):tr("编辑颜色 ")+(i+1)}"><span>${tr("颜色 ")}${i+1}</span><i></i></button>`).join("")}</div>
    </div>
    <div class="hex-row">
        <label><span>HEX</span><span>#</span><input id="hex" maxlength="7" spellcheck="false" aria-label="${tr("六位十六进制颜色")}"></label>
        ${tool("copyHex",tr("复制 HEX 色值"),"copy")}
        ${action("pickColor",tr("屏幕取色"),"drop","pick")}
    </div>
    <div id="colorBank">${colorBank()}</div>
    ${field(tr("预设颜色"),`<div class="swatches">${defaultColors.map(code=>`<button class="swatch" aria-label="${tr("使用 #")}${code}" title="#${code}" data-action="color" data-color="${code}" style="background:#${code}"></button>`).join("")}</div>`)}`;
}

let wheelPixels;
function drawWheel(){
    const canvas=$("#wheel canvas");
    if (!canvas) return;
    const context=canvas.getContext("2d"),side=canvas.width;
    if (!wheelPixels) {
        wheelPixels=context.createImageData(side,side);
        for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
            const dx=(x+.5)*2/side-1,dy=1-(y+.5)*2/side;
            const hue=(Math.atan2(dy,dx)*180/Math.PI+360)%360;
            const rgb=hsvToRgb(hue,Math.min(1,Math.hypot(dx,dy)),1);
            const offset=(y*side+x)*4;
            wheelPixels.data.set(rgb,offset);
            wheelPixels.data[offset+3]=255;
        }
    }
    context.putImageData(wheelPixels,0,0);
}

function renderLighting(){
    if (!lights || !device.lighting) {html("#panel",unavailable("lighting"));html("#footer","");return;}
    renderZones();
    html("#stageAction",`<span id="mixed"${mixed()?"":" hidden"}>${tr("各区设置不同，仅同步改动的参数")}</span>`);
    const l=light(), mode=l.mode;
    const brightness=field(tr("亮度"),`<div class="brightness"><input type="range" id="brightness" min="0" max="100" value="${l.brightness}" aria-label="${tr("灯区亮度")}"><output id="brightnessValue"></output></div>`,"intensity");
    const speed=field(tr("速度"),`<div class="brightness"><input type="range" id="speed" min="0" max="2" step="1" value="${l.tempo}" aria-label="${tr("灯效速度")}"><output id="speedValue"></output></div>`);
    html("#panel",`<div class="inner light-panel">
        ${presetLine("light")}
        ${field(tr("灯光效果"),effectMenu(mode),"effects")}
        ${colorsFor(mode)?palette():""}
        ${mode===0?note(tr("保存后，该灯区的颜色和亮度将同时归零。")):""}
        ${mode===6?note(tr("实验性整体灯效。部分固件拒绝写入彩虹波浪，保存后会回读核对。"),true):""}
        ${mode>=7?note(tr("此模式仅支持读取，请选择其他灯效。"),true):""}
        ${mode>0&&mode<7?`<div class="light-controls">${brightness}${hasSpeed(mode)?speed:""}</div>`:""}
    </div>`);
    drawWheel();
    renderFooter(tr("保存灯光"),dirtyLight(),tool("undo",tr("撤销 ⌘Z"),"undo",!undo.length)+tool("redo",tr("重做 ⇧⌘Z"),"undo",!redo.length));
    syncPalette();
}

function syncPalette() {
    const l=light();
    $("#mixed").hidden=!mixed();
    if ($("#wheel")) {
        const [h,s,v]=heldHue||rgbToHsv(rgb());
        const angle=h*Math.PI/180;
        const valueAngle=(1-v)*Math.PI-Math.PI/2;
        $("#wheel canvas").style.opacity=String(v);
        $("#wheel").setAttribute("aria-valuenow",Math.round(h));
        $("#wheel").setAttribute("aria-valuetext",`${tr("色相 ")}${Math.round(h)}${tr("°，饱和度 ")}${Math.round(s*100)}%`);
        $("#valueArc").setAttribute("aria-valuenow",Math.round(v*100));
        Object.assign($("#wheel i").style,{left:50+Math.cos(angle)*s*50+"%",top:50-Math.sin(angle)*s*50+"%"});
        $("#valueArc").title=`${tr("明度 ")}${Math.round(v*100)}${tr("% · 拖动圆弧调节")}`;
        Object.assign($("#valueArc i").style,{left:Math.cos(valueAngle)*85.3+"%",top:50+Math.sin(valueAngle)*46.27+"%"});
        const syncField=(el,value)=>{
            if (el===document.activeElement) return;
            el.value=value;
            el.setCustomValidity("");
        };
        $$(".channels input").forEach((el,i)=>syncField(el,rgb()[i]));
        syncField($("#hex"),hex(rgb()));
        $$(".steps button").forEach(el=>{
            const next=rgb()[+el.dataset.index]+Number(el.dataset.delta);
            el.disabled=next<0||next>255;
        });
        $$(".stop i").forEach((el,i)=>el.style.background="#"+hex(l.colors[i]));
    }
    if ($("#brightness")) {
        text("#brightnessValue",l.brightness+"%");
        $("#brightness").style.setProperty("--fill",l.brightness+"%");
    }
    if ($("#speed")) {
        text("#speedValue",tempos[l.tempo]??"—");
        $("#speed").style.setProperty("--fill",50*l.tempo+"%");
        $("#speed").setAttribute("aria-valuetext",tempos[l.tempo]??tr("未知速度"));
    }
    if (lights.length>1) lights.forEach((z,i)=>{
        const id=i+1;
        const swatch=$("#zone"+id);
        swatch.style.background=zonePaint(z);
        swatch.parentElement.title=`${zoneNames[id]} · ${effectName(z.mode)} · ${z.brightness}%`;
    });
    if (lights.length>1) html("#zone0",lights.map(z=>`<span style="background:${zonePaint(z)}"></span>`).join(""));
    const allowed=lights.every((z,i)=>same(z,lightValues()[i])||z.mode<=model.maxMode);
    $('#footer [data-action="save"]').disabled=!writable()||!dirtyLight()||!allowed||!!$("#panel :invalid");
    $('#footer [data-action="undo"]').disabled=!undo.length||busy;
    $('#footer [data-action="redo"]').disabled=!redo.length||busy;
    const preset=$("#preset");
    if (preset && !ui.preset) preset.value="-1";
    updatePreview();
}

function zonePaint(z) {
    if (!z.mode || !z.brightness) return "#050505";
    if ([4,6].includes(z.mode)) return "linear-gradient(135deg,#fc5353,#f4ed55,#38fabc,#548aff,#e669fc)";
    if (z.mode===7) return "#0dfdff";
    if (z.mode===3) return `linear-gradient(125deg,#${hex(z.colors[0])},#${hex(z.colors[1])})`;
    return "#"+hex(z.colors[0]);
}

function saveLights(){
    if (!dirtyLight() || $("#panel :invalid")) return;
    const zones=[];
    for (let i=0;i<lights.length;i++) if (!same(lights[i],lightValues()[i])) zones.push({id:i+1,light:copy(lights[i])});
    if (lights.length>1 && zones.some(z=>z.light.mode===6)) {
        if (lights.some(z=>!same(z,lights[0]))) return toast(tr("彩虹波浪只能用于全部区域，请先选中全部区域并统一灯效。"),true);
        modal(tr("尝试整体彩虹波浪"),note(tr("将通过整体灯光指令同时更改全部灯区。部分固件会拒绝此模式，无法保证重新写回原厂波浪。")),tr("尝试保存"),
            ()=>apply({kind:"lighting",zones:[{id:0,light:copy(lights[0])}]},tr("已核对全部灯区的彩虹波浪")));
        return;
    }
    apply({kind:"lighting",zones},zones.length>1?tr("已保存并核对 {0} 个灯区",zones.length):tr("已保存并核对{0}",zoneNames[zones[0].id]));
}

function updateView(){
    const side=ui.view==="preview" && ui.tab!=="keys";
    $("#deviceArt").classList.toggle("side-view",side);
    $("#product").classList.toggle("side-product",side);
}

function updatePreview(){
    cancelAnimationFrame(previewTimer);
    const lightPaths=model?model.zones.map((_,i)=>$$(`#deviceArt .leds [data-zone="${i+1}"]`)):[];
    const live=online()&&lights&&(ui.page==="home"||ui.page==="fx"&&ui.tab==="light");
    const animated=live&&prefs.motion&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&
        lights.some(l=>hasSpeed(l.mode)&&l.brightness);
    const start=performance.now();
    let last=-100;
    function paint(now){
        if (now-last>40) {
            last=now;
            lightPaths.forEach((paths,i)=>{
                const [color,opacity]=live ? animatedColor(lights[i],animated?(now-start)/1000:0) : ["none",0];
                for (const path of paths) {
                    path.style.fill=color;
                    path.style.opacity=opacity;
                }
            });
        }
        if (animated && !document.hidden) previewTimer=requestAnimationFrame(paint);
    }
    paint(start);
}

function wheelPointer(el,e){
    const r=el.getBoundingClientRect();
    let [h,s,v]=heldHue||rgbToHsv(rgb());
    const x=e.clientX-r.left;
    const y=e.clientY-r.top-r.height/2;
    if (el.id==="wheel") {
        const dx=x-r.width/2;
        h=(Math.atan2(-y,dx)*180/Math.PI+360)%360;
        s=clamp(Math.hypot(dx,y)/(r.width/2),0,1);
        if (v===0) v=1;
    } else {
        v=clamp(0.5-Math.atan2(y,Math.max(0,x))/Math.PI,0,1);
    }
    heldHue=[h,s,v];
    chooseRgb(hsvToRgb(h,s,v),true);
}

function initPalette(){
    document.addEventListener("visibilitychange",updatePreview);
    document.addEventListener("pointerdown",e=>{if (!e.target.closest(".effect")) closeEffects();});
    $("#panel").addEventListener("pointerdown",e=>{
        const el=e.target.closest("#wheel,#valueArc,#brightness,#speed");
        if (!el || e.button!==0) return;
        dragOrigin=copy(lights);
        if (el.matches("#wheel,#valueArc")) {
            el.setPointerCapture(e.pointerId);
            wheelPointer(el,e);
            el.onpointermove=event=>wheelPointer(el,event);
        }
        const finish=()=>{
            el.onpointermove=null;
            checkpoint(dragOrigin);
            dragOrigin=null;
            if (ui.page==="fx"&&current()==="light"&&$("#mixed")) syncPalette();
            window.removeEventListener("pointerup",finish);
            window.removeEventListener("pointercancel",finish);
        };
        window.addEventListener("pointerup",finish);
        window.addEventListener("pointercancel",finish);
    });
    $("#panel").addEventListener("keydown",e=>{
        if (!e.target.matches("#wheel,#valueArc")||!e.key.startsWith("Arrow")) return;
        e.preventDefault();
        let [h,s,v]=heldHue||rgbToHsv(rgb());
        const delta=(["ArrowUp","ArrowRight"].includes(e.key)?1:-1)*(e.shiftKey?10:1);
        if (e.target.id==="valueArc") v=clamp(v+delta/100,0,1);
        else if (["ArrowUp","ArrowDown"].includes(e.key)) s=clamp(s+delta/100,0,1);
        else h=(360+h+delta)%360;
        heldHue=[h,s,v];
        chooseRgb(hsvToRgb(h,s,v),true);
    });
}

Object.assign(handlers,{
    undo:()=>historyStep(-1),redo:()=>historyStep(1),
    stopColor:el=>{ui.color=+el.dataset.index;heldHue=null;renderPanel();},
    pickColor:()=>native("pick"),copyHex:()=>{native("copy",{value:"#"+hex(rgb())});toast(tr("已复制 #")+hex(rgb()));},
    color:el=>chooseRgb(fromHex(el.dataset.color)),
    stepRgb:el=>{
        const c=rgb().slice();
        c[+el.dataset.index]+=Number(el.dataset.delta);
        chooseRgb(c);
    },
    favorites:()=>{ui.bank="favorites";html("#colorBank",colorBank());},
    recent:()=>{ui.bank="recent";html("#colorBank",colorBank());},
    bank:(el,e)=>{
        const i=+el.dataset.index,value=prefs[ui.bank][i];
        if (ui.bank==="favorites" && (!value || e.altKey)) {
            prefs.favorites[i]=e.altKey?null:hex(rgb());
            store();
            html("#colorBank",colorBank());
        } else if(value) chooseRgb(fromHex(value));
    }
});
inputs.speed=el=>editLight(l=>l.tempo=+el.value);
inputs.brightness=el=>editLight(l=>l.brightness=+el.value);
inputs.hex=el=>{
    const value=fromHex(el.value);
    el.setCustomValidity(value?"":tr("请输入 6 位十六进制颜色"));
    if (value) chooseRgb(value);
    else syncPalette();
};
changes.hex=el=>{if (el.validity.valid) el.value=hex(rgb());};
for (let i=0;i<3;i++) inputs["rgb"+i]=el=>{
    el.setCustomValidity("");
    if (!el.value || !el.validity.valid) {el.setCustomValidity(tr("请输入 0 至 255 的整数"));syncPalette();return;}
    const value=rgb().slice();
    value[i]=+el.value;
    chooseRgb(value);
};

const effectSymbol=id=>icon("effect-"+(["none","static","breathing","morph","spectrum","pulse","loop","static"][id]??"none"));
function effectMenu(mode){
    const rows=effects.map((name,id)=>{
        if (id>model.maxMode && id!==mode) return "";
        const off=id>model.maxMode || id===6&&lights.length>1&&ui.zone!==0;
        const reason=id>model.maxMode?tr("原厂只读"):off?tr("仅全部区域"):"";
        return `<button role="option" aria-selected="${mode===id}" data-action="chooseEffect" data-index="${id}"${disabled(off)}>
            ${effectSymbol(id)}${name}<span class="spacer"></span>${off?reason:mode===id?icon("check"):""}</button>`;
    });
    return `<div class="effect">
        <button id="effect" aria-haspopup="listbox" aria-expanded="false" aria-controls="effects" data-action="effects">
            <span>${effectSymbol(mode)}</span>${effectName(mode)}<i>${icon("down")}</i>
        </button>
        <div id="effects" role="listbox" aria-label="${tr("灯光效果")}" hidden>${rows.join("")}</div>
    </div>`;
}

function closeEffects(focus=false){
    const list=$("#effects");
    if (!list || list.hidden) return;
    list.hidden=true;
    $("#effect").setAttribute("aria-expanded",false);
    if (focus) $("#effect").focus();
}

handlers.effects=()=>{
    const list=$("#effects");
    if (!list.hidden) return closeEffects(true);
    list.hidden=false;
    $("#effect").setAttribute("aria-expanded",true);
    const selected=list.querySelector('[aria-selected=true]:enabled');
    (selected||list.querySelector(":enabled")).focus({preventScroll:true});
};
handlers.chooseEffect=el=>{
    changeEffect(+el.dataset.index);
    $("#effect").focus({preventScroll:true});
};
function effectKey(e){
    const list=$("#effects");
    if (!list) return false;
    if (list.hidden) {
        if (e.target.id!=="effect" || !["ArrowUp","ArrowDown"].includes(e.key)) return false;
        e.preventDefault();
        handlers.effects();
        return true;
    }
    if (e.key==="Tab") {closeEffects(true);return true;}
    if (e.key==="Escape") {e.preventDefault();closeEffects(true);return true;}
    if (!["ArrowDown","ArrowUp","Home","End"].includes(e.key)) return false;
    e.preventDefault();
    const items=$$("#effects button:enabled");
    const i=items.indexOf(document.activeElement);
    const next=e.key==="Home"?0:e.key==="End"?items.length-1:i+(e.key==="ArrowDown"?1:-1);
    items[(next+items.length)%items.length].focus();
    return true;
}
