const actionCount=n=>n===1?tr("1 个动作"):tr("{0} 个动作",n);
const slotAt=id=>device.slots?.[id-1];
const slotUsers=id=>keys.filter(([n])=>device.buttons?.[n-1]===id).map(([,name])=>name);
const usedSlots=()=>device.slots.filter(s=>s?.count>0).length;
const pendingSequence=()=>!!macro.spec.trim() && macro.spec!==macro.generated;
const changedActions=()=>!same(macro.actions,slotAt(ui.slot)?.actions);
function dirtyKey(){
    if (!binding || !device.buttons) return false;
    if (!ui.editor) return binding.fn!==device.buttons[ui.button-1] || binding.repeat!==0;
    return slotReady(ui.slot) && (pendingSequence() || changedActions() ||
        macro.bind && macro.actions.length>0 && (binding.fn!==ui.slot || ui.repeat!==0));
}
const slotReady=id=>!!slotAt(id)&&!slotAt(id).error;

function resetButton(){
    binding=device.buttons?{fn:device.buttons[ui.button-1],repeat:0}:null;
    ui.editor=false;
    ui.query="";
}

function resetMacro(){
    const slot=slotAt(ui.slot);
    macro={actions:slot?copy(slot.actions):[],spec:"",generated:"",bind:false,error:"",parsing:false};
    ui.repeat=0;
}

function discardKey(fn){
    if (dirtyKey()) modal(tr("放弃当前编辑"),note(tr("此操作会丢弃尚未保存的按键或宏草稿。")),tr("放弃编辑"),fn);
    else fn();
}

function selectButton(id) {
    if (ui.button===id) return;
    if (ui.editor) {ui.button=id;binding={fn:device.buttons[id-1],repeat:0};renderPanel();return;}
    discardKey(()=>{ui.button=id;resetButton();renderPanel();});
}

function selectSlot(id,bind=false){
    ui.slot=id;
    resetMacro();
    ui.editor=true;
    macro.bind=bind;
    renderPanel();
    $("#panel").scrollTop=0;
}

function bindingLabel(n){
    const id=device.buttons[n-1];
    if (id===255) return buttonName(n)+tr(" · 默认");
    if (id>=1 && id<=model.slots){
        const slot=slotAt(id);
        if (slot?.count===2 && slot.actions[0]?.[0]===2) return describeAction(slot.actions[0])+tr(" · 宏 ")+id;
    }
    return bindingName(id);
}

function renderCallouts(){
    $$("#keyHighlights [data-key]").forEach(el=>{
        const id=+el.dataset.key;
        const label=buttonName(id)+" · "+bindingLabel(id);
        el.classList.toggle("selected",id===ui.button);
        el.setAttribute("aria-pressed",id===ui.button);
        el.setAttribute("aria-label",label);
        el.querySelector("title").textContent=label;
    });
    html("#stageBottom",`<div class="key-hint">${tr("选择鼠标上的按键，或从右侧拖入绑定")}</div>`);
    html("#stageAction",action("defaultKey",tr("恢复所选按键"),"undo","stage-button",ui.editor));
}

function choice(fn,name,group,off=false){
    return `<button draggable="${!off}" data-action="chooseKey" data-fn="${fn}" data-match="${esc(name.toLowerCase())}" class="key-choice${active(binding.fn===fn)}"${disabled(off)}>
        <i>${icon("grip")}</i><span>${esc(name)}</span><span class="spacer"></span>${binding.fn===fn?icon("check"):group==="macro"?icon("key"):""}</button>`;
}

function renderChoices(){
    const defaults=[255,0,66,67,68,65,69,70];
    if (isPro(model)) defaults.push(73);
    const groups=[
        [tr("预定义按键"),defaults.map(id=>choice(id,bindingName(id))).join("")],
        [tr("媒体控制"),Object.entries(media).map(([code,name])=>`<button class="key-choice" data-action="media" data-code="${code}" data-match="${name}">${icon("play")}${name}<span class="spacer"></span>${icon("plus")}</button>`).join("")],
        [`${tr("板载宏　")}${usedSlots()} / ${model.slots}`,device.slots.map((slot,i)=>{
            const label=`${tr("宏 ")}${i+1} · ${slot ? slot.count ? actionCount(slot.count) : tr("空闲"):tr("读取失败")}`;
            return `<div class="slot-row">${choice(i+1,label,"macro",!slotReady(i+1)||!slot.count)}<button class="tool" data-action="slot" data-index="${i+1}" title="${tr("查看或编辑宏 ")}${i+1}" aria-label="${tr("查看或编辑宏 ")}${i+1}">${icon("edit")}</button></div>`;
        }).join("")]
    ];
    return `<label class="search">${icon("search")}<input id="keySearch" type="search" placeholder="${tr("搜索按键或宏")}" aria-label="${tr("搜索按键或宏")}" value="${esc(ui.query)}"></label>
    <div class="key-groups">${groups.map(([title,body],i)=>`<details open><summary>${icon(i===0?"key":i===1?"play":"library")}${title}${icon("down")}</summary>${body}</details>`).join("")}
    <p class="note" id="noMatches" hidden>${tr("没有匹配项")}</p></div>`;
}

function renderKeys(){
    if (!device.buttons || !binding){html("#panel",unavailable("buttons"));html("#footer","");return;}
    renderCallouts();
    if (ui.editor) {renderMacro();return;}
    const isMacro=binding.fn>=1&&binding.fn<=model.slots;
    html("#panel",`<div class="inner key-panel">
        <div class="preset"><span>${tr("物理按键")}</span>${select("buttonId",tr("物理按键"),keys,ui.button)}</div>
        <div class="binding-now">${tr("当前绑定")}<span>${bindingLabel(ui.button)}</span></div>
        <button class="new-macro" data-action="newMacro">${tr("新建宏")}<span>${icon("plus")}</span></button>
        <div class="pending-function">${tr("更改为 ")}<strong>${bindingName(binding.fn)}</strong>
            ${isMacro?select("bindingRepeat",tr("宏重复方式"),repeatModes,binding.repeat):""}</div>
        ${binding.fn===68?note(tr("按住后暂时使用第 1 档 DPI，松开后恢复原档。")):""}
        ${[65,69,70].includes(binding.fn)?note(tr("该功能可能依赖固件或官方软件。"),true):""}
        ${renderChoices()}
    </div>`);
    if(ui.query) filterKeys();
    renderFooter(tr("保存按键"),dirtyKey());
}

function filterKeys(){
    let visible=0;
    $$(".key-choice").forEach(el=>{
        const row=el.closest(".slot-row")||el;
        row.hidden=!el.dataset.match.includes(ui.query.toLowerCase().trim());
        if (!row.hidden) visible++;
    });
    $$(".key-groups details").forEach(el=>{
        el.hidden=!el.querySelector(":scope > .key-choice:not([hidden]), .slot-row:not([hidden])");
        if (ui.query) el.open=true;
    });
    $("#noMatches").hidden=!!visible;
}

function chooseKey(fn){
    binding={fn,repeat:0};
    renderPanel();
}

function newMacro(mediaCode){
    const order=device.slots.map((_,i)=>i+1);
    if (mediaCode) order.unshift(...order.splice(7,3));
    const id=order.find(n=>slotReady(n)&&!slotAt(n).count&&!slotUsers(n).length);
    if (id===undefined) return toast(tr("没有可用的空闲宏槽。请选择一个槽位查看内容后再编辑。"),true);
    discardKey(()=>{
        selectSlot(id,true);
        if (mediaCode) {
            macro.actions=[[2,mediaCode,0,0,0,0],[1,0,0,0,0,0]];
            renderPanel();
        }
    });
}

function macroRow(a,i,locked){
    const delay=duration(a);
    const caption=describeAction(a);
    return `<div class="macro-row" data-index="${i}" title="${raw(a)}"><small>${pad(i+1)}</small><span>${esc(caption)}</span>
       <small>${delay?delay+" ms":""}</small>
       <button class="tool" data-action="editAction" aria-label="${tr("编辑第 {0} 个动作",i+1)}"${disabled(locked)}>${icon("edit")}</button>
       <button class="tool" data-action="deleteAction" aria-label="${tr("移除第 {0} 个动作",i+1)}"${disabled(locked)}>${icon("close")}</button></div>`;
}

function renderMacro(){
    const slot=slotAt(ui.slot),locked=!slotReady(ui.slot);
    const options=device.slots.map((s,i)=>[i+1,`${tr("宏 ")}${i+1}　${s?(s.count?actionCount(s.count):tr("空闲")):tr("读取失败")}`]);
    const users=slotUsers(ui.slot);
    html("#panel",`<div class="inner macro-panel">
        <div class="macro-head">${tool("closeMacro",tr("返回按键"),"back")}${select("macroSlot",tr("宏槽位"),options,ui.slot)}</div>
        ${users.length?note(tr("正在使用此宏的按键　")+users.join(tr("、")),true):""}
        ${locked?note(errorText(slot?.error||device.errors["slot"+ui.slot]),true):`
        ${presetLine("macro")}
        <label class="spec">${tr("按键序列")}<textarea id="spec" spellcheck="false" rows="2" placeholder="cmd+c delay:150 cmd+v">${esc(macro.spec)}</textarea></label>
        <div class="row">${action("generate",tr("生成动作"),"plus","outlined")}<span class="spacer"></span>${action("addAction",tr("添加单步"),"edit","outlined")}</div>
        ${note(tr("空格分隔按键，+ 连接组合键。生成会替换下方动作列表。"))}
        ${check("bindMacro",tr("同时绑定到")+buttonName(ui.button),macro.bind)}
        ${macro.bind?select("macroRepeat",tr("宏重复方式"),repeatModes,ui.repeat):""}`}
        <div id="macroPreview"></div>
    </div>`);
    renderMacroActions();
}

function renderMacroActions(){
    const locked=!slotReady(ui.slot);
    const list=macro.actions;
    const n=list.length,limit=maxActions(model);
    const error=errorText(macro.error) || (pendingSequence()&&!macro.parsing?tr("按键序列已更改，请先生成动作或清空输入。"):n>limit?tr("动作数超过 {0}，请缩短序列",limit):n&&list[n-1].slice(1,4).some(x=>x)?tr("结尾必须释放按键"):"");
    html("#macroPreview",`<div class="row"><strong>${tr("动作预览")}</strong><span class="spacer"></span><span>${n} / ${locked&&slotAt(ui.slot)?slotAt(ui.slot).count:limit}</span></div>
        ${error?note(error,true):""}
        <div class="macro-actions">${n?list.map((a,i)=>macroRow(a,i,locked)).join(""):note(tr("此宏槽没有动作。"))}</div>`);
    renderFooter(macro.bind?tr("保存并绑定"):tr("保存宏"),!locked&&n&&!error&&!macro.parsing&&dirtyKey());
}

function parsedMacro(message) {
    if (!ui.editor || !macro.parsing || macro.spec!==message.text) return;
    macro.parsing=false;
    macro.error=message.error||"";
    if (message.actions) {macro.actions=message.actions;macro.generated=message.text;}
    if ($("#macroPreview")) renderMacroActions();
}

function editAction(index){
    let a=index===null?[1,0,0,0,0,0]:macro.actions[index].slice();
    const typeNames=[[1,tr("键盘")],[2,tr("媒体键")],[0,tr("鼠标按键")]];
    const controls=()=>{
        const keyItems=[[0,tr("释放")],...Object.entries(usages).map(([n,k])=>[+n,k])];
        const keyPicker=(id,value)=>{
            const items=keyItems.slice();
            if (!usages[value]&&value) items.push([value,"0x"+byte(value)]);
            return select(id,tr("键盘按键"),items,value);
        };
        if (a[0]===1) return `<div class="row">${keyPicker("key1",a[2])}${keyPicker("key2",a[3])}</div>
            <div class="modifiers">${modifiers.map((name,i)=>check("mod"+i,name,a[1]&(1<<i))).join("")}</div>`;
        if (a[0]===2) return select("mediaCode",tr("媒体键"),[[0,tr("释放")],...Object.entries(media).map(([n,name])=>[+n,name])],a[1]+256*a[2]);
        return select("mouseKey",tr("鼠标按钮"),[[0,tr("释放")],[1,tr("左键")],[2,tr("右键")],[4,tr("中键")],[8,tr("后退")],[16,tr("前进")]],a[1]);
    };
    if (a[0]>2 || a[0]===0&&(a[2]||a[3]||![0,1,2,4,8,16].includes(a[1])) ||
        a[0]===2&&(a[2]||a[3]||a[1]&&!media[a[1]])) {
        modal(tr("原始动作"),note(tr("此动作的格式尚未确认，保留原始内容。"))+`<code>${raw(a)}</code>`);
        return;
    }
    modal(index===null?tr("添加动作"):tr("编辑动作"),`<div class="action-editor">
        ${select("actionType",tr("动作类型"),typeNames,a[0])}<div id="actionOptions">${controls()}</div>
        <label class="row">${tr("动作延时（毫秒）")}${numeric("delay",tr("延时"),duration(a),0,65535)}</label>
        ${note(tr("单步编辑需要手动添加释放动作。"))}
        </div>`,tr("确定"),()=>{
        if (!$("#delay").value || !$("#delay").reportValidity()) return false;
        const ms=+$("#delay").value;
        let result;
        if (a[0]===1) {
            const mask=modifiers.reduce((v,_,i)=>$("#mod"+i).checked?v|(1<<i):v,0);
            result=[1,mask,+$("#key1").value,+$("#key2").value];
        } else if (a[0]===2) result=[2,+$("#mediaCode").value,0,0];
        else result=[0,+$("#mouseKey").value,0,0];
        result.push(ms&255,ms>>8);
        if (index===null) macro.actions.push(result);
        else macro.actions[index]=result;
        macro.error="";
        renderMacroActions();
    });
    if ($("#actionType")) $("#actionType").onchange=e=>{
        a=[+e.target.value,0,0,0,0,0];html("#actionOptions",controls());
    };
}

function saveKeys(){
    if (!dirtyKey()) return;
    if (!ui.editor){
        const change={kind:"button",id:ui.button,function:binding.fn,repeat:binding.repeat};
        const confirm=()=>apply(change,tr("已核对{0}的绑定",buttonName(ui.button)));
        if (ui.button<=2 && binding.fn!==255) {
            modal(tr("更改主要按键"),note(tr("这会更改")+buttonName(ui.button)+tr("的默认点击操作。请确保能用触控板或其他鼠标恢复。"),true),tr("确认保存"),confirm);
        } else confirm();
        return;
    }
    const slot=slotAt(ui.slot);
    const button=macro.bind?ui.button:null;
    if (pendingSequence() || macro.parsing || macro.error) return;
    if (!changedActions() && macro.bind) {
        const change={kind:"button",id:button,function:ui.slot,repeat:ui.repeat};
        modal(tr("绑定现有宏"),note(tr("绑定宏 {0} 到{1}，保留原宏内容。",ui.slot,buttonName(button))),tr("确认绑定"),
            ()=>apply(change,tr("已保存按键绑定")));
        return;
    }
    const change={kind:"macro",slot:ui.slot,actions:copy(macro.actions),button,repeat:ui.repeat};
    const users=slotUsers(ui.slot);
    const message=tr("将{0}宏 {1}，共 {2}。",slot.count?tr("覆盖"):tr("写入"),ui.slot,actionCount(change.actions.length))+
        (button?tr("同时绑定到{0}。",buttonName(button)):"");
    modal(tr("保存板载宏"),note(message)+
        (users.length?note(tr("使用这个槽位的按键也会受影响，包括")+users.join(tr("、"))+tr("。"),true):"")+
        (change.actions.length>9?note(tr("固件可能仅返回第 1 页。长宏写入后，若回读不全将无法再次覆盖。"),true):""),
        tr("确认保存"),()=>apply(change,tr("宏已保存并核对")));
}

Object.assign(handlers,{
    defaultKey:()=>chooseKey(255),
    chooseKey:el=>chooseKey(+el.dataset.fn),
    media:el=>newMacro(+el.dataset.code),
    slot:el=>discardKey(()=>selectSlot(+el.dataset.index)),
    newMacro:()=>newMacro(),
    closeMacro:()=>discardKey(()=>{resetButton();resetMacro();renderPanel();}),
    generate:()=>{
        if (!macro.spec.trim()) {toast(tr("请输入按键序列"),true);return;}
        macro.parsing=true;
        renderMacroActions();
        send({op:"parse",text:macro.spec});
    },
    addAction:()=>editAction(null),
    editAction:el=>editAction(+el.closest(".macro-row").dataset.index),
    deleteAction:el=>{
        macro.actions.splice(+el.closest(".macro-row").dataset.index,1);
        macro.error="";renderMacroActions();
    }
});
inputs.keySearch=el=>{ui.query=el.value;filterKeys();};
inputs.spec=el=>{macro.spec=el.value;macro.parsing=false;macro.error="";renderMacroActions();};
changes.buttonId=el=>{const id=+el.value;el.value=ui.button;selectButton(id);};
changes.bindingRepeat=el=>{binding.repeat=+el.value;renderPanel();};
changes.macroSlot=el=>{const id=+el.value;el.value=ui.slot;discardKey(()=>selectSlot(id));};
changes.bindMacro=el=>{macro.bind=el.checked;renderPanel();};
changes.macroRepeat=el=>{ui.repeat=+el.value;renderMacroActions();};

let draggedFn=null;
document.addEventListener("dragstart",e=>{
    const item=e.target.closest("[data-fn]");
    if (!item) return;
    draggedFn=+item.dataset.fn;
    e.dataTransfer.effectAllowed="copy";
    e.dataTransfer.setData("text/plain",bindingName(draggedFn));
});
document.addEventListener("dragend",()=>draggedFn=null);
document.addEventListener("dragover",e=>{
    if (draggedFn!==null&&e.target.closest("[data-key]")) e.preventDefault();
});
document.addEventListener("drop",e=>{
    const target=e.target.closest("[data-key]");
    if (draggedFn===null||!target) return;
    e.preventDefault();
    const fn=draggedFn;
    const id=+target.dataset.key;
    discardKey(()=>{ui.button=id;chooseKey(fn);});
});
