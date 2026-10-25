import { L } from './vendor-globals.js';
import { lineAnchor, polygonAnchor } from './record-label-geometry.js';
import { isRecordSelected } from './record-selection.js';
import { getRecordName } from './utils.js';
import { AppState } from './state.js';

const userMapLabelSources = new Map();

function createLabelDropdowns(form) {
    const controls = [];
    for (const select of form.querySelectorAll('select:not([hidden])')) {
        const dropdown = document.createElement('div');
        dropdown.className = 'label-dropdown';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'label-dropdown-trigger';
        trigger.setAttribute('aria-haspopup', 'dialog');
        const popup = document.createElement('dialog');
        popup.className = 'label-choice-popup';
        const title = select.closest('label')?.querySelector('span')?.textContent || select.name;
        popup.setAttribute('aria-label', title);
        const header = document.createElement('div');
        header.className = 'label-choice-header';
        const heading = document.createElement('strong');
        heading.textContent = title;
        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.textContent = '×';
        closeButton.setAttribute('aria-label', '선택창 닫기');
        closeButton.onclick = () => popup.close();
        header.append(heading, closeButton);
        const list = document.createElement('div');
        list.className = 'label-dropdown-options';
        trigger.setAttribute('aria-label', select.closest('label')?.querySelector('span')?.textContent || select.name);
        select.hidden = true;
        select.after(dropdown);
        dropdown.append(trigger);
        form.append(popup);
        popup.append(header, list);
        trigger.onclick = () => {
            popup.showModal();
            const selected = list.querySelector('[aria-pressed="true"]');
            selected?.focus();
            selected?.scrollIntoView({ block: 'nearest' });
        };
        popup.addEventListener('close', () => trigger.focus());
        popup.addEventListener('keydown', event => {
            if (event.key === 'Escape') event.stopPropagation();
        });
        popup.addEventListener('click', event => {
            if (event.target !== popup) return;
            const rect = popup.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) popup.close();
        });
        const sync = () => {
            trigger.textContent = select.selectedOptions[0]?.textContent || '선택';
            for (const button of list.children) button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
        };
        for (const option of select.options) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = option.textContent;
            button.dataset.value = option.value;
            button.onclick = () => {
                select.value = option.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                popup.close();
            };
            list.append(button);
        }
        controls.push({ dropdown, sync });
    }
    const sync = () => controls.forEach(control => control.sync());
    form.addEventListener('change', sync);
    sync();
    return sync;
}
const DEFAULT_LABEL_COLOR = '#ffffff';
const DEFAULT_LABEL_STROKE_COLOR = '#000000';
const DEFAULT_LABEL_STROKE_WIDTH = 3;
const validColor = value => /^#[0-9a-f]{6}$/i.test(value || '');
const labelStrokeWidth = config => {
    const value = Number(config?.strokeWidth);
    return Number.isFinite(value) && value >= 0 && value <= 6 ? value : DEFAULT_LABEL_STROKE_WIDTH;
};
let refreshSharedLabels = () => {};
export function registerUserMapLabels(id, source) {
    if (source) userMapLabelSources.set(id, source);
    else userMapLabelSources.delete(id);
    refreshSharedLabels();
}
let openSharedLabelSettings;
export function openExternalLabelSettings(source) {
    openSharedLabelSettings?.(null, { edit: true, source });
}

export function initRecordLabels({map, drawnItems, saveToStorage, renderSurveyList, getCurrentId}) {
    const labels=L.layerGroup().addTo(map);
    const pane=map.createPane('recordLabels');
    pane.style.zIndex='650'; pane.style.pointerEvents='none';
    const style=document.createElement('style');
    style.textContent='.record-map-label{background:transparent;border:0;box-shadow:none;padding:0;line-height:1;white-space:normal;text-align:center;max-width:220px;width:max-content;overflow-wrap:anywhere;text-shadow:none;pointer-events:auto;cursor:pointer}.record-map-label.leaflet-tooltip-top{margin-top:0}.record-map-label:before{display:none}.record-label-form [hidden]{display:none!important}.record-label-toggle{min-height:44px;border:1px solid #d1d5db;border-radius:8px;display:flex;align-items:center;justify-content:center;gap:7px;color:#4b5563;font-size:14px;font-weight:700;cursor:pointer}.record-label-toggle:has(input:checked){border-color:#2563eb;background:#eff6ff;color:#2563eb}.record-label-toggle input{width:16px;height:16px;accent-color:#2563eb}.record-label-preview{min-height:48px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:8px;background:#f8f9fa;display:flex;align-items:center;justify-content:center;text-align:center;overflow-wrap:anywhere}';
    document.head.append(style);
    let frame;
    function schedule(){ if(!frame) frame=requestAnimationFrame(()=>{frame=null;render();}); }
    refreshSharedLabels = schedule;
    function labelEntries() {
        const entries = drawnItems.getLayers().map(layer => ({ layer, props: layer.feature?.properties || {}, config: layer.feature?.properties?.label }));
        for (const source of userMapLabelSources.values()) {
            if (!map.hasLayer(source.layer)) continue;
            const visit = layer => {
                if (layer.feature) entries.push({ layer, props: layer.feature.properties || {}, config: source.item.label, source });
                else layer.eachLayer?.(visit);
            };
            source.layer.eachLayer(visit);
        }
        return entries;
    }
    function viewport(){
        const rect=map.getContainer().getBoundingClientRect();
        let box=[rect.left+8,rect.top+8,rect.right-8,rect.bottom-8];
        for(const selector of ['#bottom-sheet.open','#sidebar-overlay.open .sidebar-content','#sidebar-overlay.visible .sidebar-content']) {
            const el=document.querySelector(selector);
            if(!el || !el.getClientRects().length) continue;
            const r=el.getBoundingClientRect();
            if(r.right<=box[0] || r.left>=box[2] || r.bottom<=box[1] || r.top>=box[3]) continue;
            if(selector.includes('bottom-sheet')) box[3]=Math.min(box[3],r.top-8);
            else if(r.left<=rect.left+20) box[0]=Math.max(box[0],r.right+8);
            else if(r.right>=rect.right-20) box[2]=Math.min(box[2],r.left-8);
        }
        return [box[0]-rect.left,box[1]-rect.top,box[2]-rect.left,box[3]-rect.top];
    }
    const textFor=(props,config,raw=false)=>config.mode==='text'?String(config.text||''):config.field==='name'&&!raw?getRecordName(props):String(props[config.field]??'');
    const overlaps=(first,second,gap=3)=>first.left<second.right+gap&&first.right>second.left-gap&&first.top<second.bottom+gap&&first.bottom>second.top-gap;
    function preventLabelOverlaps(items,box){
        const mapRect=map.getContainer().getBoundingClientRect();
        const bounds={left:mapRect.left+box[0],top:mapRect.top+box[1],right:mapRect.left+box[2],bottom:mapRect.top+box[3]};
        const occupied=labelEntries().filter(entry => entry.source || !entry.props.isHidden).map(entry => entry.layer)
            .filter(layer=>layer instanceof L.Marker)
            .map(layer=>layer.getElement?.()||layer._icon)
            .filter(element=>element?.getClientRects().length)
            .map(element=>{
                const rect=element.getBoundingClientRect();
                return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,isMarker:true};
            });
        for(const item of items){
            const element=item.getElement?.();
            if(!element) continue;
            element.style.translate='0 0';
            const original=element.getBoundingClientRect();
            const stepX=Math.max(16,original.width+4),stepY=Math.max(16,original.height+4);
            const candidates=[];
            for(let radius=0;radius<=10;radius++){
                for(let y=-radius;y<=radius;y++) for(let x=-radius;x<=radius;x++) {
                    if(Math.max(Math.abs(x),Math.abs(y))!==radius) continue;
                    candidates.push([x*stepX,y*stepY]);
                }
            }
            candidates.sort((a,b)=>(a[0]**2+a[1]**2)-(b[0]**2+b[1]**2));
            let placed=null;
            for(const [dx,dy] of candidates){
                const rect={left:original.left+dx,right:original.right+dx,top:original.top+dy,bottom:original.bottom+dy};
                if(rect.left<bounds.left||rect.right>bounds.right||rect.top<bounds.top||rect.bottom>bounds.bottom) continue;
                if(occupied.some(other=>overlaps(rect,other,other.isMarker?0:3))) continue;
                element.style.translate=`${dx}px ${dy}px`;
                placed=rect;
                break;
            }
            occupied.push(placed||{left:original.left,right:original.right,top:original.top,bottom:original.bottom});
        }
    }
    function render(){
        labels.clearLayers();
        const box=viewport();
        if(box[2]<=box[0] || box[3]<=box[1]) return;
        const project=coords=>{const p=map.latLngToContainerPoint([coords[1],coords[0]]);return [p.x,p.y];};
        const renderedLabels=[];
        for(const {layer, props, config, source} of labelEntries()) {
            if(!config?.enabled || (!source && props.isHidden)) continue;
            const range = config.minZoom ?? (source ? 15 : 'same');
            const minimumZoom = range === 'same' ? AppState.recordMinZoom : Number(range);
            if (map.getZoom() < minimumZoom) continue;
            const text=textFor(props,config,!!source).trim(); if(!text) continue;
            try {
                const g=layer.toGeoJSON().geometry; let anchor,offset=0,direction='center';
                if(g.type==='Point') {
                    anchor=project(g.coordinates); direction='top';
                    offset=-(Number(layer.options.icon?.options.iconAnchor?.[1])||18)-2;
                } else if(g.type==='LineString' || g.type==='MultiLineString') {
                    anchor=lineAnchor((g.type==='LineString'?[g.coordinates]:g.coordinates).map(line=>line.map(project)),box);
                    offset=0; direction='top';
                } else if(g.type==='Polygon' || g.type==='MultiPolygon') {
                    anchor=polygonAnchor((g.type==='Polygon'?[g.coordinates]:g.coordinates).map(p=>p.map(r=>r.map(project))),box);
                }
                if(!anchor || anchor[0]<box[0] || anchor[0]>box[2] || anchor[1]<box[1] || anchor[1]>box[3]) continue;
                const content=document.createElement('span');
                content.textContent=text;
                content.style.whiteSpace='pre-wrap';
                content.style.fontSize=`${Math.min(40,Math.max(10,Number(config.fontSize ?? config.size)||13))}px`;
                content.style.color=validColor(config.color)?config.color:DEFAULT_LABEL_COLOR;
                content.style.webkitTextStroke=`${labelStrokeWidth(config)}px ${validColor(config.strokeColor)?config.strokeColor:DEFAULT_LABEL_STROKE_COLOR}`;
                content.style.paintOrder='stroke fill';
                content.style.fontWeight=config.bold===true?'700':'400';
                content.style.fontStyle=config.italic===true?'italic':'normal';
                const tooltip = L.tooltip({permanent:true,interactive:true,direction,offset:[0,offset],pane:'recordLabels',className:'record-map-label',opacity:1})
                    .setLatLng(map.containerPointToLatLng(anchor)).setContent(content).addTo(labels);
                renderedLabels.push(tooltip);
                tooltip.on('click', event => {
                    L.DomEvent.stopPropagation(event.originalEvent);
                    if (source) source.edit();
                    else open(props.id, { edit: true });
                });
            } catch(error) { console.warn('기록 라벨 위치 계산 실패',error); }
        }
        preventLabelOverlaps(renderedLabels,box);
    }
    const resolveLayers = target => drawnItems.getLayers().filter(layer => (
        target === 'selected'
            ? isRecordSelected(layer)
            : String(layer.feature?.properties?.id) === String(target === 'current' ? getCurrentId() : target)
    ));
    const isEnabled = target => resolveLayers(target).some(layer => layer.feature?.properties?.label?.enabled === true);
    const labelIcon = off => `<svg viewBox="0 0 24 24" aria-hidden="true"><text x="12" y="15.5" text-anchor="middle" font-size="10" font-weight="800" font-family="Arial, sans-serif" fill="currentColor">abc</text>${off ? '<line x1="4" y1="19" x2="20" y2="5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : ''}</svg>`;
    const syncMenuItem = (element, target) => {
        if (!element) return;
        const enabled = isEnabled(target);
        element.innerHTML = `${labelIcon(enabled)} ${enabled ? '라벨 끄기' : '라벨 표시'}`;
    };
    async function disableLayers(layers) {
        for (const layer of layers) {
            if (layer.feature?.properties?.label) layer.feature.properties.label.enabled = false;
        }
        await saveToStorage();
        renderSurveyList?.();
        schedule();
    }
    function open(target, options = {}){
        const external = options.source;
        const defaultColor=DEFAULT_LABEL_COLOR;
        const defaultStrokeColor=DEFAULT_LABEL_STROKE_COLOR;
        const layers=external ? external.layers : resolveLayers(target);
        if(!layers.length){alert('라벨을 표시할 기록을 선택하세요.');return;}
        document.querySelectorAll('.more-context-menu,.dropdown-menu').forEach(el=>{el.classList.remove('visible');if(el.classList.contains('more-context-menu'))el.style.display='none';});
        if (!external && !options.edit && target !== 'selected' && layers[0].feature?.properties?.label?.enabled === true) {
            void disableLayers(layers);
            return;
        }
        document.getElementById('record-label-modal')?.remove();
        const overlay=document.createElement('div'); overlay.id='record-label-modal';overlay.className='nav-modal-overlay visible';overlay.style.cssText='display:flex;align-items:center;justify-content:center;z-index:13000';
        overlay.innerHTML=`
            <div role="dialog" aria-modal="true" aria-labelledby="record-label-title" onclick="event.stopPropagation()" style="width:min(420px, calc(100vw - 32px)); max-height:calc(100vh - 48px); overflow:auto; background:#fff; border-radius:12px; padding:18px; box-sizing:border-box; -webkit-user-select:text; user-select:text; -webkit-touch-callout:default;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px;">
                    <div id="record-label-title" style="font-size:17px; font-weight:800; color:#111827;">라벨 설정</div>
                    <button type="button" class="label-close" aria-label="닫기" style="width:34px; height:34px; border:0; background:#f3f4f6; border-radius:50%; color:#6b7280; font-size:20px; line-height:1;">&times;</button>
                </div>
                <form class="record-label-form">
                    <div class="label-count" style="margin-bottom:12px; font-size:11px; line-height:1.45; color:#6b7280;"></div>
                    <label style="display:block; margin-bottom:12px;">
                        <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">라벨 표시 범위</span>
                        <select name="minZoom" style="width:100%; min-height:44px; border:1px solid #d1d5db; border-radius:8px; padding:0 12px; font-size:15px; background:#fff; box-sizing:border-box;">
                            ${external ? '' : '<option value="same">기록과 동일 (기본값)</option>'}
                            ${Array.from({length:22},(_,index)=>index+1).map(zoom=>`<option value="${zoom}">${zoom}레벨부터${external && zoom===15 ? ' (기본값)' : ''}</option>`).join('')}
                        </select>
                    </label>
                    <label style="display:block; margin-bottom:12px;">
                        <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">내용 선택</span>
                        <select name="mode" style="width:100%; min-height:44px; border:1px solid #d1d5db; border-radius:8px; padding:0 12px; font-size:15px; background:#fff; box-sizing:border-box;"><option value="field">속성 선택</option><option value="text">직접 입력</option></select>
                    </label>
                    <label class="label-field" style="display:block; margin-bottom:12px;">
                        <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">속성</span>
                        <select name="field" style="width:100%; min-height:44px; border:1px solid #d1d5db; border-radius:8px; padding:0 12px; font-size:15px; background:#fff; box-sizing:border-box;"></select>
                    </label>
                    <label class="label-text" hidden style="display:block; margin-bottom:12px;">
                        <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">라벨 내용</span>
                        <textarea name="text" maxlength="300" style="width:100%; min-height:76px; border:1px solid #d1d5db; border-radius:8px; padding:10px 12px; font-size:14px; line-height:1.45; resize:vertical; box-sizing:border-box;"></textarea>
                    </label>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
                        <label>
                            <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">폰트 크기</span>
                            <select name="fontSize" style="width:100%; min-height:44px; border:1px solid #d1d5db; border-radius:8px; padding:0 12px; font-size:15px; background:#fff; box-sizing:border-box;">${[10,11,12,13,14,16,18,20,24,28,32,36,40].map(size=>`<option value="${size}">${size}px</option>`).join('')}</select>
                        </label>
                        <label>
                            <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">글자 색상</span>
                            <input name="color" type="color" style="width:100%; height:44px; border:1px solid #d1d5db; border-radius:8px; padding:5px 8px; background:#fff; box-sizing:border-box;">
                        </label>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
                        <label>
                            <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">스트로크 굵기</span>
                            <select name="strokeWidth" style="width:100%; min-height:44px; border:1px solid #d1d5db; border-radius:8px; padding:0 12px; font-size:15px; background:#fff; box-sizing:border-box;">${[0,1,1.5,2,2.5,3,4,5,6].map(width=>`<option value="${width}">${width === 0 ? '없음' : `${width}px`}</option>`).join('')}</select>
                        </label>
                        <label>
                            <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">스트로크 색상</span>
                            <input name="strokeColor" type="color" style="width:100%; height:44px; border:1px solid #d1d5db; border-radius:8px; padding:5px 8px; background:#fff; box-sizing:border-box;">
                        </label>
                    </div>
                    <div style="margin-bottom:12px;">
                        <span style="display:block; font-size:12px; font-weight:700; color:#4b5563; margin-bottom:6px;">글자 모양</span>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                            <label class="record-label-toggle"><input name="bold" type="checkbox">굵게</label>
                            <label class="record-label-toggle"><input name="italic" type="checkbox">기울임</label>
                        </div>
                    </div>
                    <div class="record-label-preview label-preview" style="margin-bottom:6px;"></div>
                    <div style="font-size:11px; line-height:1.45; color:#6b7280;">선택한 속성이 비어 있는 기록에는 라벨을 표시하지 않습니다.</div>
                    <div style="display:flex; gap:8px; margin-top:16px;">
                        <button type="button" class="label-default" style="flex:1; min-height:44px; border:0; border-radius:8px; background:#eff6ff; color:#2563eb; font-size:14px; font-weight:700;">기본값</button>
                        <button type="button" class="label-disable" style="flex:1; min-height:44px; border:0; border-radius:8px; background:#fff1f2; color:#be123c; font-size:14px; font-weight:700;">표시 끄기</button>
                        <button type="button" class="label-cancel" style="flex:1; min-height:44px; border:0; border-radius:8px; background:#f3f4f6; color:#4b5563; font-size:14px; font-weight:700;">취소</button>
                        <button type="submit" style="flex:1; min-height:44px; border:0; border-radius:8px; background:#2563eb; color:#fff; font-size:14px; font-weight:800;">저장</button>
                    </div>
                </form>
            </div>`;
        const form=overlay.querySelector('form'),mode=form.elements.mode,field=form.elements.field,input=form.elements.text,fontSize=form.elements.fontSize,color=form.elements.color,strokeWidth=form.elements.strokeWidth,strokeColor=form.elements.strokeColor,bold=form.elements.bold,italic=form.elements.italic;
        // Keep the shared controls and handlers while arranging both label editors alike.
        const dialog=overlay.querySelector('[role=dialog]');
        dialog.classList.add('label-settings-dialog');
        const count=form.querySelector('.label-count');
        const preview=form.querySelector('.label-preview');
        const help=preview.nextElementSibling;
        const oldActions=help.nextElementSibling;
        const rangeField=form.elements.minZoom.closest('label');
        const modeField=mode.closest('label');
        const attributeField=field.closest('label');
        const textField=input.closest('label');
        const fontRow=fontSize.closest('label').parentElement;
        const strokeRow=strokeWidth.closest('label').parentElement;
        const shapeRow=bold.closest('.record-label-toggle').parentElement.parentElement;
        const createSection=(title,...children)=>{
            const section=document.createElement('section');
            section.className='label-settings-section';
            const heading=document.createElement('h3');
            heading.textContent=title;
            section.append(heading,...children);
            return section;
        };
        const previewPanel=document.createElement('div');
        previewPanel.className='label-preview-panel';
        const previewCaption=document.createElement('span');
        previewCaption.className='label-preview-caption';
        previewCaption.textContent='미리보기';
        previewPanel.append(previewCaption,preview);
        for(const [control,caption] of [[color,'글자색'],[strokeColor,'테두리색']]){
            const label=control.closest('label');
            label.classList.add('label-color-control');
            label.querySelector('span').textContent=caption;
            const swatch=document.createElement('div');
            swatch.className='label-color-swatch';
            const value=document.createElement('span');
            value.className='label-color-value';
            swatch.append(control,value);
            label.append(swatch);
        }
        fontRow.classList.add('label-style-grid');
        strokeRow.classList.add('label-style-grid');
        strokeWidth.closest('label').querySelector('span').textContent='테두리 굵기';
        shapeRow.classList.add('label-shape-row');
        for(const [control,text,description] of [[bold,'B','굵게'],[italic,'I','기울임']]){
            const toggle=control.closest('label');
            toggle.replaceChildren(control);
            toggle.title=description;
            control.setAttribute('aria-label',description);
            const glyph=document.createElement('span');
            glyph.textContent=text;
            glyph.className=control===bold?'label-bold-glyph':'label-italic-glyph';
            toggle.append(glyph);
        }
        const secondaryActions=document.createElement('div');
        secondaryActions.className='label-secondary-actions';
        secondaryActions.append(form.querySelector('.label-default'),form.querySelector('.label-disable'));
        oldActions.className='label-primary-actions';
        const footer=document.createElement('div');
        footer.className='label-settings-footer';
        footer.append(secondaryActions,oldActions);
        help.classList.add('label-settings-help');
        help.textContent='선택한 속성에 값이 없으면 라벨이 표시되지 않습니다.';
        form.replaceChildren(count,previewPanel,
            createSection('라벨 내용',modeField,attributeField,textField,help),
            createSection('글자 스타일',fontRow,strokeRow,shapeRow),
            createSection('표시 조건',rangeField),footer);
        const names={name:'기록명',address:'주소',description:'메모',createdAt:'생성일',updatedAt:'수정일'};
        const excluded=new Set(['id','label','photos','photo','groupId','displayOrder','isHidden','memo']);
        const fields=new Set(['name']);
        for(const layer of layers) for(const [key,value] of Object.entries(layer.feature.properties)) {
            if(!excluded.has(key) && !key.startsWith('custom') && ['string','number','boolean'].includes(typeof value)) fields.add(key);
        }
        for(const key of fields){const opt=document.createElement('option');opt.value=key;opt.textContent=names[key]||key;field.append(opt);}
        const config=layers.length===1?layers[0].feature.properties.label:null;
        const minZoom=form.elements.minZoom;
        minZoom.value=String(config?.minZoom ?? (external ? 15 : 'same'));
        mode.value=config?.mode==='text'?'text':'field';field.value=fields.has(config?.field)?config.field:'name';input.value=config?.text||'';
        fontSize.value=String(Math.min(40,Math.max(10,Number(config?.fontSize ?? config?.size)||13)));
        color.value=validColor(config?.color)?config.color:defaultColor;
        strokeWidth.value=String(labelStrokeWidth(config));
        strokeColor.value=validColor(config?.strokeColor)?config.strokeColor:defaultStrokeColor;
        bold.checked=config?.bold===true;
        italic.checked=config?.italic===true;
        form.querySelector('.label-count').textContent=external ? `${external.name} 지도에 적용` : `${layers.length}개 기록에 적용`;
        let fieldButton;
        const update=()=>{if(fieldButton)fieldButton.textContent=field.value||'속성 선택';const preview=form.querySelector('.label-preview');form.querySelector('.label-field').hidden=mode.value!=='field';form.querySelector('.label-text').hidden=mode.value!=='text';preview.textContent=textFor(layers[0].feature.properties,{mode:mode.value,field:field.value,text:input.value},!!external)||'(값 없음)';preview.style.fontSize=`${fontSize.value}px`;preview.style.color=color.value;preview.style.webkitTextStroke=`${strokeWidth.value}px ${strokeColor.value}`;preview.style.paintOrder='stroke fill';preview.style.textShadow='none';preview.style.fontWeight=bold.checked?'700':'400';preview.style.fontStyle=italic.checked?'italic':'normal';};
        if (external) {
            field.hidden = true;
            fieldButton = document.createElement('button');
            fieldButton.type = 'button';
            fieldButton.className = 'user-map-label-field';
            fieldButton.style.cssText = field.style.cssText;
            fieldButton.style.textAlign = 'left';
            field.after(fieldButton);
            const select = value => {
                if (![...field.options].some(option => option.value === value)) field.add(new Option(value, value));
                field.value = value;
                update();
            };
            select(config?.field || '');
            fieldButton.onclick = () => external.selectField(select);
        }
        form.addEventListener('input',update);form.addEventListener('change',update);update();
        const syncColorValues=()=>{
            for(const control of [color,strokeColor]) control.nextElementSibling.textContent=control.value.toUpperCase();
        };
        form.addEventListener('input',syncColorValues);
        form.addEventListener('change',syncColorValues);
        syncColorValues();
        const syncDropdowns = createLabelDropdowns(form);
        form.querySelector('.label-default').onclick=()=>{
            mode.value='field';
            field.value=external ? '' : 'name';
            input.value='';
            fontSize.value='13';
            color.value=defaultColor;
            strokeWidth.value=String(DEFAULT_LABEL_STROKE_WIDTH);
            strokeColor.value=defaultStrokeColor;
            minZoom.value=external ? '15' : 'same';
            bold.checked=false;
            italic.checked=false;
            input.setCustomValidity('');
            update();
            syncColorValues();
            syncDropdowns();
        };
        const close=()=>{overlay.remove();document.removeEventListener('keydown',escape);schedule();};
        const escape=e=>{if(e.key==='Escape')close();};document.addEventListener('keydown',escape);
        overlay.onclick=e=>{if(e.target===overlay)close();};form.querySelector('.label-cancel').onclick=close;overlay.querySelector('.label-close').onclick=close;
        async function apply(enabled){
            if (enabled && external && mode.value === 'field' && !field.value) { fieldButton.focus(); return; }
            if(enabled && mode.value==='text' && !input.value.trim()){input.focus();input.setCustomValidity('라벨 내용을 입력하세요.');input.reportValidity();return;}
            input.setCustomValidity('');
            if (external) {
                const next = enabled ? {enabled:true,minZoom:Number(minZoom.value),mode:mode.value,field:field.value,text:input.value.trim(),fontSize:Number(fontSize.value),color:color.value,strokeWidth:Number(strokeWidth.value),strokeColor:strokeColor.value,bold:bold.checked,italic:italic.checked} : {...config, enabled:false};
                await external.save(next);
                close(); schedule(); return;
            }
            for(const layer of layers) {
                if(enabled) layer.feature.properties.label={enabled:true,minZoom:minZoom.value==='same'?'same':Number(minZoom.value),mode:mode.value,field:field.value,text:input.value.trim(),fontSize:Number(fontSize.value),color:color.value,strokeWidth:Number(strokeWidth.value),strokeColor:strokeColor.value,bold:bold.checked,italic:italic.checked};
                else if(layer.feature.properties.label) layer.feature.properties.label.enabled=false;
            }
            close(); await saveToStorage();renderSurveyList?.();schedule();
        }
        input.addEventListener('input',()=>input.setCustomValidity(''));
        form.onsubmit=e=>{e.preventDefault();void apply(true);};form.querySelector('.label-disable').onclick=()=>apply(false);
        document.body.append(overlay);form.querySelector('.label-dropdown-trigger')?.focus();
    }
    window.openRecordLabelSettings=open;
    openSharedLabelSettings = open;
    window.editRecordLabelSettings=target=>open(target,{edit:true});
    window.isRecordLabelEnabled=isEnabled;
    window.syncRecordLabelMenuItem=syncMenuItem;
    map.on('moveend zoomend resize draw:edited draw:deleted',schedule);
    drawnItems.on('layeradd layerremove',schedule);
    document.addEventListener('records-changed',schedule);
    document.addEventListener('record-display-range-changed',schedule);
    document.addEventListener('label-display-range-changed',schedule);
    for(const id of ['bottom-sheet','sidebar-overlay']) {
        const el=document.getElementById(id);if(el){new MutationObserver(schedule).observe(el,{attributes:true,attributeFilter:['class','style']});el.addEventListener('transitionend',schedule);}
    }
    schedule();
}
