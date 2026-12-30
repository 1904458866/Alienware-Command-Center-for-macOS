const effects = ["关闭", "常亮", "呼吸", "渐变", "光谱循环", "脉冲", "彩虹波浪", "默认蓝色"];
const zoneNames = ["全部区域", "外星人徽标", "灯条"];
const tempos = ["慢", "中", "快"];
const calibrations = ["已完成", "校准中", "已超时", "校准失败"];
const keys = [[1, "左键"], [2, "右键"], [3, "滚轮中键"], [4, "后侧键"], [5, "前侧键"], [9, "提高 DPI"], [10, "降低 DPI"]];
const functions = {255:"默认功能", 0:"禁用", 64:"自定义键", 65:"切换配置", 66:"提高 DPI", 67:"降低 DPI", 68:"狙击模式", 69:"Fn 1", 70:"Fn 2"};
const media = {181:"下一首", 182:"上一首", 205:"播放 / 暂停", 226:"静音", 233:"增大音量", 234:"减小音量"};
const defaultColors = ["0000F0","1E3CF0","28A0F0","00F046","14DC12","78F000","C8F400","F08000","F00000","B40078","B400B4","3200F0"];
const usages = {
    40:"Enter",41:"Esc",42:"Backspace",43:"Tab",44:"空格",45:"-",46:"=",47:"[",48:"]",49:"\\",51:";",52:"'",53:"反引号",
    54:",",55:".",56:"/",57:"Caps Lock",74:"Home",75:"Page Up",76:"Delete",77:"End",78:"Page Down",
    79:"→",80:"←",81:"↓",82:"↑"
};
"ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890".split("").forEach((name,i)=>usages[4+i]=name);
for (let i=1; i<=12; i++) usages[57+i]="F"+i;
const modifiers = ["Ctrl","Shift","Option","⌘","右 Ctrl","右 Shift","右 Option","右 ⌘"];
const repeatModes = [[0,"单次"],[224,"按住重复"],[225,"切换重复"]];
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
const effectName = mode => effects[mode] ?? "模式 0x"+byte(mode);
const bindingName = id => id>=1 && id<=10 ? "宏 "+id : functions[id] ?? "功能 0x"+byte(id);
const buttonName = id => keys.find(item=>item[0]===id)[1];
const activeDpi = info => info.dpi[info.active];
const rateText = rate => rate<=3 ? (rate+1)+" ms · "+Math.round(1000/(rate+1))+" Hz" : "档位 0x"+byte(rate);
const lodValues=[0,2,4,6];
const lodText = lod => lodValues.includes(lod) ? (0.5+lod/4).toFixed(2)+" mm" : "原始值 "+lod;
const raw = action => action.map(byte).join(" ");
const pad = n => String(n).padStart(2,"0");
const timeLabel = t => {const d=new Date(t);return pad(d.getHours())+":"+pad(d.getMinutes())};
const dateLabel = t => {const d=new Date(t);return (d.getMonth()+1)+" 月 "+d.getDate()+" 日 "+timeLabel(t)};
const duration = action => action[4]+action[5]*256;

function describeAction(action) {
    const [type,mask,k1,k2] = action;
    const delay=duration(action);
    if (type===2) {
        const code=mask+k1*256;
        return code===0 ? "释放媒体键" : media[code] ?? "媒体键 0x"+hidHex(code);
    }
    if (type===0) {
        if ((k1|k2)!==0) return "鼠标动作 · "+raw(action);
        if (mask===0) return "释放鼠标按键";
        return Array.from({length:8},(_,i)=>i).filter(i=>mask & (1<<i)).map(i=>"鼠标键 "+(i+1)).join(" + ");
    }
    if (type!==1) return "未知动作 · "+raw(action);
    const parts = modifiers.filter((_,i)=>mask & (1<<i));
    for(const k of [k1,k2]) if (k) parts.push(usages[k] ?? "HID 0x"+byte(k));
    return parts.length ? parts.join(" + ") : delay ? "等待" : "释放键盘按键";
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
    if (prior && prior.level===battery.level && prior.charging===battery.charging &&
        prior.critical===battery.critical && time-prior.time < 300000) return false;
    history.push({time,level:battery.level,charging:battery.charging,critical:battery.critical});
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
    const d=p.data;
    if (p.kind==="light") return listOf(d,2,isLight) && (!d.some(l=>l.mode===6) || same(d[0],d[1]));
    if (p.kind==="dpi") return d && integer(d.active,0,4) && listOf(d.dpi,5,n=>integer(n,100,16000)&&n%100===0);
    if (p.kind==="sensor") return d && integer(d.rate,0,3) && lodValues.includes(d.lod);
    if (p.kind==="macro") return Array.isArray(d) && d.length>0 && d.length<=99 &&
        d.every(a=>listOf(a,6,n=>integer(n,0,255))&&a[0]<=2) && d[d.length-1].slice(1,4).every(n=>!n);
    return false;
}

function readPresets(text) {
    const file=JSON.parse(text);
    if (file?.format!=="AW610M/2" || !Array.isArray(file.presets) || !file.presets.every(validPreset)) {
        throw new Error("请选择 Alienware Command Center 导出的有效预设文件");
    }
    return file.presets;
}
