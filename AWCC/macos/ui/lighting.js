let undo=[],redo=[],heldHue,dragOrigin;
const lightIds=()=>ui.zone===0 ? lights.map((_,i)=>i) : [ui.zone-1];
const light=()=>lights[lightIds()[0]];
const rgb=()=>light().colors[ui.color];
function sameLight(a,b){
    if (a.mode!==b.mode) return false;
    if (a.mode===0) return true;
    if (a.brightness!==b.brightness || hasSpeed(a.mode)&&a.tempo!==b.tempo) return false;
    if (a.mode===1) return same(a.colors[0],b.colors[0]);
    return !colorsFor(a.mode) || same(a.colors,b.colors);
}
function changedLights(){
    const saved=lightValues();
    return lights.map((_,i)=>i).filter(i=>!sameLight(lights[i],saved[i]));
}
const dirtyLight=()=>!!lights && !!device.lighting && changedLights().length>0;
function colorsFor(mode){
    if (model.maxMode===6&&[2,3,5].includes(mode)) return 3;
    return mode===3?2:[1,2,5].includes(mode)?1:0;
}
const hasSpeed=mode=>[2,3,4,5,6].includes(mode);
const mixed=()=>ui.zone===0 && lights.some(z=>!sameLight(z,lights[0]));

function resetLighting(color=0) {
    ui.color=color;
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

function editLight(change){
    const before=dragOrigin||copy(lights);
    lightIds().forEach(index=>change(lights[index]));
    if (!dragOrigin) checkpoint(before);
    syncPalette();
}

function changeEffect(mode) {
    heldHue=null;
    ui.color=0;
    const before=copy(lights);
    if (mode===6) {
        const wave=copy(light());
        wave.mode=6;
        lights=lights.map(()=>copy(wave));
    } else {
        lightIds().forEach(i=>lights[i].mode=mode);
        const saved=lightValues();
        lights.forEach((z,i)=>{
            if (z.mode===6) lights[i]=copy(saved[i]);
        });
    }
    checkpoint(before);
    renderPanel();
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
            <span class="tick">${icon("check")}</span>${id?`<b>${id}</b>`:""}${name}<i id="zone${id}">${id?"":"<span></span>".repeat(lights.length)}</i></button>`).join("")}</div>`);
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
            <div id="wheel" tabindex="0" role="slider" aria-label="${tr("色轮，左右调节色相，上下调节饱和度")}" title="${tr("拖动调整色相和饱和度 · 方向键精调")}" aria-valuemin="0" aria-valuemax="360"><i></i></div>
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

function renderLighting(){
    if (!lights || !device.lighting) {html("#panel",unavailable("lighting"));html("#footer","");return;}
    renderZones();
    const mixedWave=mixed()&&lights.some(z=>z.mode===6);
    html("#stageAction",'<span id="mixed" hidden></span>');
    const l=light(), mode=l.mode;
    const zoneWave=mode===6&&lights.length>1&&ui.zone!==0;
    const brightness=field(tr("亮度"),`<div class="brightness"><input type="range" id="brightness" min="0" max="100" value="${l.brightness}" aria-label="${tr("灯区亮度")}"><output id="brightnessValue"></output></div>`,"intensity");
    const speed=field(tr("速度"),`<div class="brightness"><input type="range" id="speed" min="0" max="2" step="1" value="${l.tempo}" aria-label="${tr("灯效速度")}"><output id="speedValue"></output></div>`);
    html("#panel",`<div class="inner light-panel">
        ${presetLine("light")}
        ${field(tr("灯光效果"),effectMenu(mode),"effects")}
        ${!mixedWave&&colorsFor(mode)?palette():""}
        ${mode===0?note(tr("保存后，该灯区的颜色和亮度将同时归零。")):""}
        ${zoneWave?note(tr("选中全部区域可调整彩虹波浪，或为当前灯区选择其他灯效。")):""}
        ${mode===6&&!zoneWave&&!mixedWave?note(tr("实验性整体灯效。部分固件拒绝写入彩虹波浪，保存后会回读核对。"),true):""}
        ${mode>=7?note(tr("此模式仅支持读取，请选择其他灯效。"),true):""}
        ${!zoneWave&&!mixedWave&&mode>0&&mode<7?`<div class="light-controls">${brightness}${hasSpeed(mode)?speed:""}</div>`:""}
    </div>`);
    renderFooter(tr("同步灯光"),true,tool("undo",tr("撤销 ⌘Z"),"undo",!undo.length)+tool("redo",tr("重做 ⇧⌘Z"),"undo",!redo.length));
    syncPalette();
}

function syncPalette() {
    const l=light();
    const hint=$("#mixed");
    if (mixed()) hint.textContent=lights.some(z=>z.mode===6)?tr("请选择统一的灯效，再调整全部区域"):tr("各区设置不同，仅同步改动的参数");
    else if ($("#brightness") && !l.brightness) hint.textContent=tr("灯区亮度为 0%，调高亮度即可预览灯效");
    else hint.textContent="";
    hint.hidden=!hint.textContent;
    if ($("#wheel")) {
        const [h,s,v]=heldHue||rgbToHsv(rgb());
        const angle=h*Math.PI/180;
        const valueAngle=(1-v)*Math.PI-Math.PI/2;
        $("#wheel i").style.background="#"+hex(rgb());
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
        const paint=zonePaint(z);
        swatch.style.background=paint;
        $("#zone0").children[i].style.background=paint;
        swatch.parentElement.title=`${zoneNames[id]} · ${effectName(z.mode)} · ${z.brightness}%`;
    });
    const changed=changedLights();
    const save=$('#footer [data-action="save"]');
    if (!pending) save.lastChild.textContent=changed.length?tr("保存灯光"):tr("同步灯光");
    save.disabled=!writable()||!writableLights(changed)||!!$("#panel :invalid");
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

function writableLights(changed){
    const ids=changed.length?changed:lightIds();
    if (ids.some(i=>lights[i].mode>model.maxMode)) return null;
    if (lights.length>1 && ids.some(i=>lights[i].mode===6)) {
        if (ui.zone!==0 || mixed()) return null;
    }
    return ids;
}

function saveLights(){
    const ids=writableLights(changedLights());
    if (!ids || $("#panel :invalid")) return;
    if (lights.length>1 && lights[ids[0]].mode===6) {
        modal(tr("尝试整体彩虹波浪"),note(tr("将通过整体灯光指令同时更改全部灯区。部分固件会拒绝此模式，无法保证重新写回原厂波浪。")),tr("尝试保存"),
            ()=>apply({kind:"lighting",zones:[{id:0,light:copy(lights[0])}]},tr("已核对全部灯区的彩虹波浪")));
        return;
    }
    const zones=ids.map(i=>({id:i+1,light:copy(lights[i])}));
    apply({kind:"lighting",zones},zones.length>1?tr("已保存并核对 {0} 个灯区",zones.length):tr("已保存并核对{0}",zoneNames[zones[0].id]));
}

function updateView(){
    const side=ui.view==="preview" && ui.tab!=="keys";
    const dark=device.info?.sku!==1;
    const view=ui.page==="home" || ui.page==="fx"&&side?".view-preview":".view-top";
    const visible=["home","fx"].includes(ui.page) || ui.page==="performance"&&ui.test==="buttons";
    $("#deviceArt").classList.toggle("side-view",side);
    $("#deviceArt").classList.toggle("dark-shell",dark);
    $("#product").classList.toggle("side-product",side);
    for (const image of $$("#deviceArt image")) {
        const source=visible&&image.parentElement.matches(view)&&!image.classList.contains(dark?"shell-white":"shell-dark")?image.dataset.src:null;
        if (image.getAttribute("href")===source) continue;
        if (source===null) image.removeAttribute("href");
        else image.setAttribute("href",source);
    }
    return view;
}

function previewZone(path,light,motion,zone){
    const {mode,brightness,tempo}=light;
    const duration=[5000,3100,1650][tempo];
    const animated=motion&&duration&&brightness&&hasSpeed(mode);
    const colors=previewColors(light);
    const layout=[ui.page,mode,animated?duration:0,colors.length].join("-");
    zone.style.opacity=mode>0&&mode<=7?brightness/100:0;
    if (zone.source===path && zone.layout===layout) {
        for (let i=0;i<zone.children.length;i++) zone.children[i].style.fill="#"+hex(colors[i]);
        return;
    }
    zone.source=path;
    zone.layout=layout;
    zone.replaceChildren();
    const base=document.createElementNS(path.namespaceURI,"svg");
    const group=path.parentNode.cloneNode(false);
    group.append(path.cloneNode(true));
    base.append(group);
    zone.append(base);
    const art=path.ownerSVGElement;
    if (ui.page==="fx") {
        const {x,y,width,height}=base.getBBox();
        const frame=art.viewBox.baseVal;
        Object.assign(zone.style,{left:100*x/frame.width+"%",top:100*y/frame.height+"%",
            width:100*width/frame.width+"%",height:100*height/frame.height+"%"});
        base.setAttribute("viewBox",[x,y,width,height].join(" "));
    } else base.setAttribute("viewBox",art.getAttribute("viewBox"));
    const timing={duration,iterations:Infinity};
    for (const [index,color] of colors.entries()) {
        const layer=index?base.cloneNode(true):base;
        layer.style.fill="#"+hex(color);
        if (index) zone.append(layer);
        if (!animated) break;
        if (mode===2) {
            const opacity=Array.from({length:33},(_,i)=>0.59+0.41*Math.cos(i*Math.PI/16));
            layer.animate({opacity},timing);
        } else if (mode===5) {
            layer.animate({opacity:[1,0.12,1],easing:"steps(1,end)"},timing);
        } else if (index>0) {
            const n=colors.length;
            const fade=[{opacity:0,offset:(index-1)/n},{opacity:1,offset:index/n}];
            if (index<n-1) fade.push({opacity:1,offset:(index+1)/n},{opacity:0,offset:(index+1)/n});
            layer.style.opacity=0;
            layer.animate(fade,timing);
        }
    }
}

function updatePreview(){
    const view=updateView();
    const visible=online() && lights && (ui.page==="home"||ui.page==="fx"&&ui.tab==="light");
    const paths=visible?$$("#deviceArt "+view+" .leds path"):[];
    const zones=$$("#product .light-zone");
    for (const zone of zones.slice(paths.length)) zone.remove();
    const motion=prefs.motion&&!document.hidden&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
    paths.forEach((path,i)=>{
        const zone=zones[i]||document.createElement("div");
        if (!zones[i]) {
            zone.className="light-zone";
            $("#product").append(zone);
        }
        previewZone(path,lights[+path.dataset.zone-1],motion,zone);
    });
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
        else {
            if (v===0) v=1;
            if (["ArrowUp","ArrowDown"].includes(e.key)) s=clamp(s+delta/100,0,1);
            else h=(360+h+delta)%360;
        }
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
