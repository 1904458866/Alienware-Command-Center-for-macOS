let effects, physicalButtons, tempos, calibrations, functions, media, usages, modifiers, repeatModes;
function modelLabels(){
    effects = [tr("关闭"), tr("常亮"), tr("呼吸"), tr("渐变"), tr("光谱循环"), tr("脉冲"), tr("彩虹波浪"), tr("默认蓝色")];
    physicalButtons=[[1,tr("左键")],[2,tr("右键")],[3,tr("滚轮中键")],[4,tr("后侧键")],[5,tr("前侧键")]];
    tempos = [tr("慢"), tr("中"), tr("快")];
    calibrations = [tr("已完成"), tr("校准中"), tr("已超时"), tr("校准失败")];
    functions = {255:tr("默认功能"), 0:tr("禁用"), 64:tr("自定义键"), 65:tr("切换配置"), 66:tr("提高 DPI"), 67:tr("降低 DPI"), 68:tr("狙击模式"), 69:"Fn 1", 70:"Fn 2", 73:tr("切换按键层")};
    media = {181:tr("下一首"), 182:tr("上一首"), 205:tr("播放 / 暂停"), 226:tr("静音"), 233:tr("增大音量"), 234:tr("减小音量")};
    usages = {
        40:"Enter",41:"Esc",42:"Backspace",43:"Tab",44:tr("空格"),45:"-",46:"=",47:"[",48:"]",49:"\\",51:";",52:"'",53:tr("反引号"),
        54:",",55:".",56:"/",57:"Caps Lock",74:"Home",75:"Page Up",76:"Delete",77:"End",78:"Page Down",
        79:"→",80:"←",81:"↓",82:"↑"
    };
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890".split("").forEach((name,i)=>usages[4+i]=name);
    for (let i=1; i<=12; i++) usages[57+i]="F"+i;
    modifiers = ["Ctrl","Shift","Option","⌘",tr("右 Ctrl"),tr("右 Shift"),tr("右 Option"),tr("右 ⌘")];
    repeatModes = [[0,tr("单次")],[224,tr("按住重复")],[225,tr("切换重复")]];
}
modelLabels();

let models=[], model, keys=[], zoneNames=[];
const modelName=()=>model?.name ?? tr("Alienware 鼠标");
const isPro=m=>m?.name==="Alienware Pro Mouse";
const maxActions=m=>isPro(m)?200:99;
const hasLighting=()=>model?.zones.length>0 && !bluetooth();
const hasBattery=()=>!!model && (wireless() || model.vid===0x413c && model.receiver!==null) && !bluetooth();
const hasCalibration=()=>model?.lod.length>0 && !bluetooth();
const canTest=()=>online()||bluetooth();

function selectModel(m){
    model=m;
    zoneNames=m?[tr("全部区域"),...m.zones.map(name=>tr(name))]:[];
    const extra=m?.name==="AW720M"?{6:tr("右后侧键"),7:tr("右前侧键")}:{6:tr("左键外侧前键"),7:tr("左键外侧后键"),8:tr("拇指前键")};
    const names={...Object.fromEntries(physicalButtons),...extra,9:m?.buttons.includes(10)?tr("提高 DPI"):tr("切换 DPI"),10:tr("降低 DPI")};
    keys=m?m.buttons.map(id=>[id,names[id]]):[];
}

const defaultColors = ["0000F0","1E3CF0","28A0F0","00F046","14DC12","78F000","C8F400","F08000","F00000","B40078","B400B4","3200F0"];
const copy = value => JSON.parse(JSON.stringify(value));
function same(a,b) {
    if (a===b) return true;
    if (!a || !b || typeof a!=="object" || typeof b!=="object" || Array.isArray(a)!==Array.isArray(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length && keys.every(k=>same(a[k],b[k]));
}
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const byte = n => n.toString(16).padStart(2,"0").toUpperCase();
const hex = rgb => rgb.map(byte).join("");
const fromHex = value => /^#?[\da-f]{6}$/i.test(value.trim()) ?
    value.trim().replace("#","").match(/../g).map(s=>parseInt(s,16)) : null;
const hidHex = v => v.toString(16).toUpperCase().padStart(4,"0");
const effectName = mode => effects[mode] ?? tr("模式 0x")+byte(mode);
const bindingName = id => id>=1 && id<=model.slots ? tr("宏 ")+id : functions[id] ?? tr("功能 0x")+byte(id);
const buttonName = id => keys.find(item=>item[0]===id)[1];
const activeDpi = info => info.dpi[info.active];
const dpiLabel = info => tr("第 {0} 档",info.active+1)+" · "+activeDpi(info)+" DPI";
const proHz=[1000,500,250,125,8000,4000,2000];
const rateCodes=()=>isPro(model)?(wireless()?[5,6,0,1,2,3]:[4,5,6,0,1,2,3]):[0,1,2,3];
const rateHz=(rate,m=model)=>isPro(m)?proHz[rate]:rate<=3?Math.round(1000/(rate+1)):null;
function rateText(rate,m=model){
    const hz=rateHz(rate,m);
    if (!hz) return tr("档位 0x")+byte(rate);
    return (isPro(m)?"":(rate+1)+" ms · ")+hz+" Hz";
}
function lodText(lod,m=model){
    if (!m.lod.includes(lod)) return tr("原始值 ")+lod;
    const mm=isPro(m)?(lod===6?1:2):0.5+lod/4;
    return mm.toFixed(2)+" mm";
}
const raw = action => action.map(byte).join(" ");
const pad = n => String(n).padStart(2,"0");
const timeLabel = t => {const d=new Date(t);return pad(d.getHours())+":"+pad(d.getMinutes())};
const dateLabel = t => {const d=new Date(t);return d.toLocaleDateString(english?"en-US":"zh-CN",{month:"short",day:"numeric"})+" "+timeLabel(t)};
const duration = action => action[4]+action[5]*256;

function describeAction(action) {
    const [type,mask,k1,k2] = action;
    const delay=duration(action);
    if (type===2) {
        const code=mask+k1*256;
        return code===0 ? tr("释放媒体键") : media[code] ?? tr("媒体键 0x")+hidHex(code);
    }
    if (type===0) {
        if ((k1|k2)!==0) return tr("鼠标动作 · ")+raw(action);
        if (mask===0) return tr("释放鼠标按键");
        return Array.from({length:8},(_,i)=>i).filter(i=>mask & (1<<i)).map(i=>tr("鼠标键 ")+(i+1)).join(" + ");
    }
    if (type!==1) return tr("未知动作 · ")+raw(action);
    const parts = modifiers.filter((_,i)=>mask & (1<<i));
    for(const k of [k1,k2]) if (k) parts.push(usages[k] ?? "HID 0x"+byte(k));
    return parts.length ? parts.join(" + ") : delay ? tr("等待") : tr("释放键盘按键");
}

function rgbToHsv(rgb) {
    const [r,g,b]=rgb.map(n=>n/255);
    const v=Math.max(r,g,b), diff=v-Math.min(r,g,b);
    if (!diff) return [0,0,v];
    const hue = v===r ? (g-b)/diff : v===g ? (b-r)/diff+2 : (r-g)/diff+4;
    return [(hue*60+360)%360,diff/v,v];
}

function hsvToRgb(h,s,v) {
    const f=n=>{
        const k=(n+h/60)%6;
        return Math.round(255*v*(1-s*Math.max(0,Math.min(k,4-k,1))));
    };
    return [f(5),f(3),f(1)];
}

function animatedColor(light,seconds) {
    const {mode,brightness,tempo,colors} = light;
    let rgb=colors[0], alpha=brightness/100;
    const phase=tempo<=2 ? seconds/[5,3.1,1.65][tempo]%1 : 0;
    if (!mode || mode>7 || brightness===0) return ["none",0];
    if (mode===2) alpha*=0.18+0.82*(1+Math.cos(phase*2*Math.PI))/2;
    if (mode===5) alpha*=phase<0.5 ? 1 : 0.12;
    if (mode===3) {
        const list=colors[2].some(v=>v) ? colors : colors.slice(0,2);
        const i=Math.floor(phase*list.length), next=(i+1)%list.length;
        const t=phase*list.length-i;
        rgb=list[i].map((v,j)=>Math.round(v*(1-t)+list[next][j]*t));
    }
    if (mode===4 || mode===6) rgb=hsvToRgb(phase*360,1,1);
    if (mode===7) rgb=[0,255,255];
    return ["#"+hex(rgb),alpha];
}

function addSample(history,battery,time) {
    const prior=history[history.length-1];
    if (prior && prior.model===modelName() && prior.level===battery.level && prior.charging===battery.charging &&
        prior.critical===battery.critical && time-prior.time < 300000) return false;
    history.push({model:modelName(),time,level:battery.level,charging:battery.charging,critical:battery.critical});
    const first=history.findIndex(p=>p.time>=time-30*86400000);
    if (first>0) history.splice(0,first);
    return true;
}

const integer = (value,min,max) => Number.isInteger(value) && value>=min && value<=max;
const listOf = (data,length,check) => Array.isArray(data) && data.length===length && data.every(check);
const isLight = l => l && integer(l.mode,0,6) && integer(l.brightness,0,100) && integer(l.tempo,0,2) &&
    listOf(l.colors,3,c=>listOf(c,3,n=>integer(n,0,255)));

function validPreset(p) {
    if (!p || typeof p.name!=="string" || !p.name.trim() || p.name.length>48) return false;
    const d=p.data,m=models.find(item=>item.name===p.model);
    if (!m) return false;
    if (p.kind==="light") return m.zones.length>0 && listOf(d,m.zones.length,l=>isLight(l)&&l.mode<=m.maxMode)
        && (!d.some(l=>l.mode===6) || d.every(l=>same(l,d[0])));
    if (p.kind==="dpi") return d && integer(d.active,0,m.levels-1) && listOf(d.dpi,m.levels,n=>integer(n,0,m.maxDpi)&&n%100===0)
        && d.dpi[0]>0 && d.dpi[d.active]>0 && (isPro(m)?listOf(d.rates,5,n=>integer(n,0,6)):d.rates==null);
    if (p.kind==="sensor") return d && (isPro(m)?d.rate==null:integer(d.rate,0,3))
        && (m.lod.length?m.lod.includes(d.lod):d.lod==null);
    if (p.kind==="macro") return Array.isArray(d) && d.length>0 && d.length<=maxActions(m) &&
        d.every(a=>listOf(a,6,n=>integer(n,0,255))&&a[0]<=2) && d[d.length-1].slice(1,4).every(n=>!n);
    return false;
}

function readPresets(text) {
    const file=JSON.parse(text);
    if (file?.format==="AW610M/2" && Array.isArray(file.presets)) {
        file.presets=file.presets.map(p=>({...p,model:"AW610M"}));
    }
    if (!["AW610M/2","AWCC/3"].includes(file?.format) || !Array.isArray(file.presets) || !file.presets.every(validPreset)) {
        throw new Error(tr("请选择 Alienware Command Center 导出的有效预设文件"));
    }
    return file.presets;
}
