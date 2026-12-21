// Keep the analytic fit separate from its display polygon and from the QA rim.
function fitColumns(prefix=''){
 return usingOuter()?['主测拟合半径_px','主测拟合支持比例','原图拟合圆心X_px','原图拟合圆心Y_px','圆周绝对残差P90_px','最长弱或偏离弧段_度','圆形假设复核'].map(x=>prefix+x):[]
}
function fitValues(m,file){
 if(!usingOuter())return [];
 const c=m&&!m.invalid&&matchesCircle(m)?m.circle:null;
 return c?[c.r,c.support,c.x+(file.rect?.x||0),c.y+(file.rect?.y||0),c.p90,c.arcDeg,c.shapeFlag?'需核对':'']:[null,null,null,null,null,null,null]
}
function exportMethodNote(){
 return usingOuter()?'独立外缘拟合取拟合圆直径。手描轮廓取等效圆直径。':'StarDist 分割或手描轮廓均取等效圆直径。'
}
// Offline OOXML export. Rows are individual organoids. Measurements remain editable
// in sheet 1, with a stable key to keep the derived sheets correct after sorting.
async function makeBook(rows, leaderboard=[]) {
  if (!Array.isArray(rows)) throw new TypeError('请提供单球测量记录。');
  if (!Array.isArray(leaderboard)) throw new TypeError('请提供候选排名列表。');
  const zip = new LocalZip();
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const write = (part, content) => zip.add(part, xml + content);
  const esc = value => String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const literal = value => esc(String(value == null ? '' : value).replace(/_x([\dA-Fa-f]{4})_/g,'_x005F_x$1_'));
  const letters = n => { let s=''; for(;n>0;n=Math.floor((n-1)/26)) s=String.fromCharCode(65+(n-1)%26)+s; return s; };
  const nDays = rows.reduce((n,r)=>Math.max(n, (r.diameters || []).length),0) || 7;
  if(nDays > 16378 || rows.length*nDays > 1048572 || leaderboard.length > 1048572) throw new Error('记录超出 Excel 的行列上限，请分批导出。');
  const days=Array.from({length:nDays},(_,i)=>'Day '+(i+1));
  const names=['单球直径','相对直径','净变化','逐日核查'];
  const album=rows.some(r=>Array.isArray(r.photos));
  if(album) names.push('七日图像');
  const showRanking=album || leaderboard.length>0;
  if(showRanking) names.push('清晰度排名');
  const titles=[usingOuter()?'单球直径  ·  µm':'单球等效直径  ·  µm','相对 Day 1 的直径  ·  基线 100%','相对 Day 1 的净变化  ·  基线 0%','逐日轮廓核查'];
  const captions=[
    usingOuter()?'独立外缘拟合直径 = 2 × 拟合半径（像素）× 像素标定。手描按投影面积计算等效圆直径。空白表示缺测。':'StarDist 分割和手描均按二维投影面积 A 计算等效圆直径 D = 2√(A/π)。空白表示缺测。',
    '相对直径 = 当日直径 ÷ Day 1 直径。显示 120% 即当日直径为首日的 1.2 倍。',
    '净变化 = 当日直径 ÷ Day 1 直径 − 1。显示 +20% 即比首日增大 20%，负值表示减小。',
    '逐日核对同一目标、轮廓边缘、邻近球体黏连、失焦和遮挡。自动轮廓需人工复核。'
  ];
  const tips=[
    '组内名次按同一视野排列。'+(showRanking?'跨视野名次见「清晰度排名」。':'')+'请在「逐日核查」复核轮廓后再做统计。',
    '当日或首日缺测时留空。修改「单球直径」中的测量值后，百分比会随之更新。',
    '当日或首日缺测时留空。净变化以直径为准，不能直接代表面积或体积变化。',
    '直径和百分比随「单球直径」更新。方法与备注保留导出时的记录。无法确认同一目标时，请保留缺测。'
  ];
  const colors=['0E746D','24688C','525E9A','9D6827'];
  const formats=['#,##0.00','0.0%','"+"0.0%;[Red]"-"0.0%;0.0%','0.0'];
  const fonts=[['203649',11,0],['FFFFFF',16,1],['DBECEF',10,0],['FFFFFF',10,1],['38586A',10,0],['115953',11,1],['8A561D',10,0],['123C63',11,1]];
  const fills=['142F43','EAF2F5','F5F9FA','FFFFFF','E2F2EE','FFF2D8','E7F0F8',...colors];
  const xfs=[], xf=(font,fill,align='center',num=0,wrap=0)=>{
    xfs.push('<xf numFmtId="'+num+'" fontId="'+font+'" fillId="'+fill+'" borderId="0" xfId="0" applyAlignment="1" applyNumberFormat="1" applyFill="1" applyFont="1"><alignment horizontal="'+align+'" vertical="center"'+(wrap?' wrapText="1"':'')+(align==='left'?' indent="1"':'')+'/></xf>');
    return xfs.length-1;
  };
  xf(0,0,'general');
  const title=xf(1,2,'left'), subtitle=xf(2,2,'left',0,1), help=xf(4,3,'left',0,1);
  const heading=colors.map((_,i)=>xf(3,9+i));
  const stripe=[5,4].map(fill=>({
    group:xf(0,fill,'left',0,1), id:xf(5,fill), rank:xf(4,fill), score:xf(4,fill,'center',167),
    value:[164,165,166].map(num=>xf(0,fill,'center',num)), method:xf(4,fill,'center',0,1), note:xf(4,fill,'left',0,1)
  }));
  const baseline=[164,165,166].map(num=>xf(7,8,'center',num));
  const summary=xf(5,6), warning=xf(6,7,'left',0,1);
  const photoLabels=album?[6,8].map(fill=>xf(5,fill,'center',0,1)):[];
  const clearScore=xf(5,6,'center',167), lowScore=xf(6,7,'center',167);
  const weakDay=xf(6,7,'center',0,1), orderScore=xf(7,8,'center',167);
  await write('xl/styles.xml','<styleSheet xmlns="'+main+'">'+
    '<numFmts count="'+formats.length+'">'+formats.map((f,i)=>'<numFmt numFmtId="'+(164+i)+'" formatCode="'+esc(f)+'"/>').join('')+'</numFmts>'+
    '<fonts count="'+fonts.length+'">'+fonts.map(([color,size,bold])=>'<font>'+(bold?'<b/>':'')+'<sz val="'+size+'"/><color rgb="FF'+color+'"/><name val="Microsoft YaHei"/></font>').join('')+'</fonts>'+
    '<fills count="'+(fills.length+2)+'"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
    fills.map(color=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+color+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills>'+
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="'+xfs.length+'">'+xfs.join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  const cell=(ref,style,value,formula)=>{
    const start='<c r="'+ref+'" s="'+style+'"';
    if(formula) return start+(value==null?' t="str"':'')+'><f>'+esc(formula)+'</f><v>'+(value==null?'':value)+'</v></c>';
    if(typeof value==='number' && Number.isFinite(value)) return start+'><v>'+value+'</v></c>';
    if(value==null || value==='') return start+'/>';
    return start+' t="inlineStr"><is><t xml:space="preserve">'+literal(value)+'</t></is></c>';
  };
  const row=(n,height,cells)=>'<row r="'+n+'" ht="'+height+'" customHeight="1">'+cells+'</row>';
  const val=(r,d)=>{const v=(r.diameters||[])[d];return Number.isFinite(v)&&v>0?v:null;};
  const cache=(r,d,k)=>{
    const v=val(r,d), first=val(r,0);
    if(k===0) return v;
    if(v==null||first==null) return null;
    return v/first-(k===2?1:0);
  };
  const last=Math.max(5,rows.length+4);
  const keyCol=letters(6+nDays);
  const range=col=>"'单球直径'!$"+col+"$5:$"+col+"$"+last;
  const matchKey=key=>'MATCH('+key+','+range(keyCol)+',0)';
  function linked(key,d,k) {
    const v='INDEX('+range(letters(5+d))+','+key+')';
    const first='INDEX('+range('E')+','+key+')';
    const ok='ISNUMBER('+v+'),'+v+'>0'+(k?',ISNUMBER('+first+'),'+first+'>0':'');
    return 'IFERROR(IF(AND('+ok+'),'+v+(k?'/'+first:'')+(k===2?'-1':'')+',""),"")';
  }
  for(let k=0;k<4;k++) {
    const detail=k===3;
    const labels=detail?['视野','目标','时间点','直径 (µm)','相对直径','净变化',usingOuter()?'测量方法':'轮廓方法','核查备注']:
      ['视野','目标','组内名次','候选评分',...days,k?'可比天数':'有效天数'];
    const widths=detail?[30,13,12,15,15,15,22,56]:[30,13,14,13,...days.map(()=>13),14];
    const end=letters(labels.length), index=letters(labels.length+1);
    const nRows=4+rows.length*(detail?nDays:1);
    const body=[
      row(1,36,cell('A1',title,String(k+1).padStart(2,'0')+'    '+titles[k])),
      row(2,29,cell('A2',subtitle,captions[k])),
      row(3,29,cell('A3',help,tips[k])),
      row(4,27,labels.concat('记录索引').map((label,i)=>cell(letters(i+1)+'4',heading[k],label)).join(''))
    ];
    rows.forEach((r,j)=>{
      const n=j+5, key=j+1, s=stripe[j%2];
      const base=(i,st)=>cell('A'+i,st.group,String(r.group || ''))+cell('B'+i,st.id,String(r.id==null?'':r.id));
      if(!detail) {
        let cells=base(n,s)+cell('C'+n,s.rank,r.rank)+cell('D'+n,s.score,r.score);
        let count=0;
        days.forEach((_,d)=>{
          const value=cache(r,d,k);
          if(value!=null) count++;
          cells+=cell(letters(5+d)+n,d?s.value[k]:baseline[k],value,k?linked('$'+index+n,d,k):null);
        });
        const dr='E'+n+':'+letters(4+nDays)+n;
        cells+=cell(end+n,summary,count,k?'COUNT('+dr+')':'COUNTIF('+dr+',">0")');
        cells+=cell(index+n,0,key,k?matchKey(key):null);
        body.push(row(n,String(r.group||'').length>24?39:29,cells));
      } else {
        days.forEach((label,d)=>{
          const i=5+j*nDays+d, st=stripe[j%2];
          let cells=base(i,st)+cell('C'+i,d?st.rank:summary,label);
          for(let metric=0;metric<3;metric++) cells+=cell(letters(4+metric)+i,st.value[metric],cache(r,d,metric),linked('$'+index+i,d,metric));
          const method=(r.methods||[])[d]||'', note=String((r.notes||[])[d]||'');
          cells+=cell('G'+i,st.method,method)+cell('H'+i,note||val(r,d)==null?warning:st.note,note||(val(r,d)==null?'缺测':''))+cell(index+i,0,key,matchKey(key));
          body.push(row(i,Math.min(340,Math.max(31,18*Math.ceil(note.length/24)+8,String(r.group||'').length>24?39:0)),cells));
        });
      }
    });
    const widthsXml=widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
    await write('xl/worksheets/sheet'+(k+1)+'.xml','<worksheet xmlns="'+main+'">'+
      '<sheetPr><tabColor rgb="FF'+colors[k]+'"/><pageSetUpPr fitToPage="1"/></sheetPr>'+
      '<dimension ref="A1:'+index+nRows+'"/><sheetViews><sheetView showGridLines="0" zoomScale="85" workbookViewId="0">'+
      '<pane xSplit="2" ySplit="4" topLeftCell="C5" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C5" sqref="C5"/></sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="22"/><cols>'+widthsXml+'<col min="'+(widths.length+1)+'" max="'+(widths.length+1)+'" width="13" customWidth="1" hidden="1"/></cols>'+
      '<sheetData>'+body.join('')+'</sheetData><autoFilter ref="A4:'+index+nRows+'"/>'+
      '<mergeCells count="3">'+[1,2,3].map(i=>'<mergeCell ref="A'+i+':'+end+i+'"/>').join('')+'</mergeCells>'+
      '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.45" header="0.2" footer="0.2"/>'+
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+
      '<headerFooter><oddFooter>&amp;L&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>');
  }
  const links=entries=>'<Relationships xmlns="'+pkg+'/relationships">'+entries.map(([kind,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+kind+'" Target="'+path+'"/>').join('')+'</Relationships>';
  const media=[];
  if(album) {
    // One independent, embedded image per target/day. Use fixed dimensions to
    // avoid distortion when the sheet's default font or the column width changes.
    const dr='http://schemas.openxmlformats.org/drawingml/2006';
    const anchors=[], end=letters(1+nDays), inset=5*9525, extent=176*9525;
    const cells=[
      row(1,34,cell('A1',title,'七日图像    /    单球直径与轮廓')),
      row(2,25,cell('A2',subtitle,'每行追踪同一视野内的一个目标。按 Day 1 至 Day '+nDays+' 排列，点击图片可复制或放大。')),
      row(3,27,cell('A3',help,'图像是导出时的静态记录。编辑「单球直径」后，图中标注不会同步更新。未裁图的位置留空，缺测不计作 0。复核说明见「逐日核查」。')),
      row(4,25,['视野  /  目标  /  组内名次',...days].map((label,i)=>cell(letters(i+1)+'4',heading[0],label)).join(''))
    ];
    for(let j=0;j<rows.length;j++){
      const r=rows[j], n=j+5;
      const target=String(r.id==null?'':r.id), group=String(r.group||'');
      const label=group+'\n\n'+target+(r.rank==null?'':'   ·   第 '+r.rank+' 名');
      let values=cell('A'+n,photoLabels[j%2],label);
      for(let d=0;d<nDays;d++){
        const photo=r.photos&&r.photos[d];
        values+=cell(letters(d+2)+n,stripe[j%2].method,null);
        if(photo==null)continue;
        if(!(photo instanceof Blob)||!photo.size||photo.type&&!/^image\/jpe?g$/i.test(photo.type))
          throw new Error('七日图像读取失败，请重试导出。'+group+' '+target+' '+days[d]);
        const id=media.length+1, filename='image'+id+'.jpeg';
        await zip.add('xl/media/'+filename,photo);
        media.push(['image','../media/'+filename]);
        const description=[group,target,days[d],val(r,d)==null?'缺测':val(r,d).toFixed(1)+' µm',(r.methods||[])[d],(r.notes||[])[d]].filter(Boolean).join(' · ');
        anchors.push('<xdr:oneCellAnchor><xdr:from><xdr:col>'+(d+1)+'</xdr:col><xdr:colOff>'+inset+'</xdr:colOff>'+
          '<xdr:row>'+(n-1)+'</xdr:row><xdr:rowOff>'+inset+'</xdr:rowOff></xdr:from><xdr:ext cx="'+extent+'" cy="'+extent+'"/>'+
          '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'+id+'" name="Image '+id+'" descr="'+esc(description)+'"/>'+
          '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>'+
          '<xdr:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>'+
          '<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>');
      }
      cells.push(row(n,140,values));
    }
    if(media.length){
      await write('xl/drawings/drawing1.xml','<xdr:wsDr xmlns:xdr="'+dr+'/spreadsheetDrawing" xmlns:a="'+dr+'/main" xmlns:r="'+rel+'">'+anchors.join('')+'</xdr:wsDr>');
      await write('xl/drawings/_rels/drawing1.xml.rels',links(media));
      await write('xl/worksheets/_rels/sheet5.xml.rels',links([['drawing','../drawings/drawing1.xml']]));
    }
    await write('xl/worksheets/sheet5.xml','<worksheet xmlns="'+main+'" xmlns:r="'+rel+'">'+
      '<sheetPr><tabColor rgb="FF0E746D"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:'+end+(rows.length+4)+'"/>'+
      '<sheetViews><sheetView showGridLines="0" tabSelected="1" zoomScale="80" workbookViewId="0">'+
      '<pane xSplit="1" ySplit="4" topLeftCell="B5" activePane="bottomRight" state="frozen"/>'+
      '<selection pane="bottomRight" activeCell="B5" sqref="B5"/></sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="22"/><cols><col min="1" max="1" width="27" customWidth="1"/>'+
      '<col min="2" max="'+(nDays+1)+'" width="27" customWidth="1"/></cols><sheetData>'+cells.join('')+'</sheetData>'+
      '<mergeCells count="3">'+[1,2,3].map(i=>'<mergeCell ref="A'+i+':'+end+i+'"/>').join('')+'</mergeCells>'+
      '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.45" header="0.2" footer="0.2"/>'+
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+
      '<headerFooter><oddFooter>&amp;L&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter>'+
      (media.length?'<drawing r:id="rId1"/>':'')+'</worksheet>');
  }
  if(showRanking) {
    // Ranking is a pre-measurement snapshot. Preserve the caller's order and
    // full numeric precision, including unselected and unmeasured candidates.
    const labels=['总名次','视野编号','视野名称','局部区','目标','区内名次','组内名次','已选','七日清晰度','最弱时间点','最低清晰度',
      'Day 1','Day 2','Day 3','Day 4','Day 5','Day 6','Day 7','同球相似度','局部区一致度','背景干净度','排序分'];
    const widths=[11,12,25,11,10,13,13,10,16,17,16,10,10,10,10,10,10,10,16,18,16,13];
    const end=letters(labels.length), nRows=leaderboard.length+4;
    const body=[
      row(1,34,cell('A1',title,'清晰度排名    /    全部合格候选')),
      row(2,26,cell('A2',subtitle,'总名次按七日清晰度跨视野排列。组内名次在同一视野内比较，区内名次只比较同一视野的同一局部区。筛选「已选」即可查看入选目标。')),
      row(3,29,cell('A3',help,'Day 1 至 Day 7 为各时间点的清晰度。分值为 0 至 100 分，按未舍入值排序，空白表示未评分。橙色标出该球有评分的时间点中清晰度最低的一项或并列项。仅七次直径严格递增且通过对焦核查的目标参与排名，增长幅度不加分。')),
      row(4,27,labels.map((label,i)=>cell(letters(i+1)+'4',heading[i<11?0:i<18?1:2],label)).join(''))
    ];
    const points=x=>Number.isFinite(x)?x*100:null;
    leaderboard.forEach((item,j)=>{
      const n=j+5, st=stripe[j%2];
      const field=String(item.group??''), parts=field.match(/^(\d+)\s+([\s\S]*)$/);
      const name=parts?parts[2]:field;
      const daily=Array.from({length:7},(_,i)=>points((item.daily||[])[i]));
      const valid=daily.filter(x=>x!=null);
      const minimum=valid.length?Math.min(...valid):null;
      const low=daily.map((x,i)=>x!=null&&x===minimum?i+1:null).filter(Boolean);
      const when=low.length?'Day '+low.join('、'):null;
      const values=[item.overall,parts?parts[1]:null,name,item.zone,item.id,item.localRank,item.rank,
        item.checked==null?null:item.checked?'是':'否',points(item.sharpness),when,minimum,
        ...daily,points(item.similarity),points(item.consistency),points(item.clean),points(item.score)];
      const styles=[st.id,st.rank,st.group,st.rank,st.id,st.rank,st.rank,item.checked?summary:st.rank,
        clearScore,weakDay,lowScore,...daily.map(x=>x!==null&&x===minimum?lowScore:st.score),
        st.score,st.score,st.score,orderScore];
      const height=Math.min(340,Math.max(30,18*Math.ceil(name.length/11)+8,low.length>3?48:0));
      body.push(row(n,height,values.map((value,i)=>cell(letters(i+1)+n,styles[i],value)).join('')));
    });
    const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
    await write('xl/worksheets/sheet'+names.length+'.xml','<worksheet xmlns="'+main+'">'+
      '<sheetPr><tabColor rgb="FF24688C"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:'+end+nRows+'"/>'+
      '<sheetViews><sheetView showGridLines="0" zoomScale="80" workbookViewId="0">'+
      '<pane xSplit="5" ySplit="4" topLeftCell="F5" activePane="bottomRight" state="frozen"/>'+
      '<selection pane="bottomRight" activeCell="F5" sqref="F5"/></sheetView></sheetViews>'+
      '<sheetFormatPr defaultRowHeight="22"/><cols>'+columns+'</cols><sheetData>'+body.join('')+'</sheetData>'+
      '<autoFilter ref="A4:'+end+nRows+'"/><mergeCells count="3">'+
      [1,2,3].map(i=>'<mergeCell ref="A'+i+':'+end+i+'"/>').join('')+'</mergeCells>'+
      '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.45" header="0.2" footer="0.2"/>'+
      '<pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+
      '<headerFooter><oddFooter>&amp;L&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>');
  }
  await write('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><bookViews><workbookView activeTab="'+(album?4:0)+'"/></bookViews><sheets>'+
    names.map((name,i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets>'+
    '<definedNames>'+names.map((name,i)=>'<definedName name="_xlnm.Print_Titles" localSheetId="'+i+'">\''+name+'\'!$1:$4</definedName>').join('')+'</definedNames>'+
    '<calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1"/></workbook>');
  await write('_rels/.rels',links([['officeDocument','xl/workbook.xml']]));
  await write('xl/_rels/workbook.xml.rels',links([...names.map((_,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']),['styles','styles.xml']]));
  const part=(path,type)=>'<Override PartName="/xl/'+path+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>';
  await write('[Content_Types].xml','<Types xmlns="'+pkg+'/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    (media.length?'<Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>':'')+
    part('workbook','sheet.main')+part('styles','styles')+names.map((_,i)=>part('worksheets/sheet'+(i+1),'worksheet')).join('')+'</Types>');
  return new Blob([zip.finish()],{type:mime});
}

// Quantitative labels use the unrounded measurements from the same tracked frame
// as the exported table. All drawing takes place on throwaway copies.
const picFont='Arial, "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
function paintText(k,text,x,y,h,color,bold=600,align='left',maxWidth=Infinity){
 k.textAlign=align;k.textBaseline='middle';k.fillStyle=color;k.font=bold+' '+h+'px '+picFont;
 if(isFinite(maxWidth))k.fillText(text,x,y,maxWidth);else k.fillText(text,x,y)
}
function photoNote(g,r,i,m){
 const d=diameter(g,m);
 const text=d?(m.circle?'拟合直径 ':m.method==='手描轮廓'?'手描直径 ':'直径 ')+d.toFixed(1)+' µm':!m?'未测量':m.method==='人工排除'?'不计直径':'直径缺测';
 const caution=!!(d&&measurementWarning(g,r,i,m));
 const label=!d?'':caution?'需复核':m.method==='手描轮廓'?'手描':'';
 return {d,text,caution,label,col:caution?'#ffca4d':'#45f6cb'}
}
function targetMark(k,x,y,w){
 k.save();k.translate(x,y);k.lineWidth=Math.max(1,w*.004);const l=w*.026,s=w*.010;
 k.beginPath();for(let i=0;i<4;i++){k.moveTo(-l,-s);k.lineTo(-l,-l);k.lineTo(-s,-l);k.rotate(Math.PI/2)}
 k.shadowColor='#182d36';k.shadowBlur=w*.006;k.strokeStyle='#ffe38a';k.stroke();k.restore()
}
function labelFrame(c,g,r,i,q,m,withEdge=true,withScale=true){
 const k=ctx(c),w=c.width,u=w/459,mag=w/g.px,info=photoNote(g,r,i,m);
 k.save();
 if(withScale)scale(c,g);
 if(withEdge&&info.d)stroke(k,m.poly,q.left,q.top,mag,info.col,Math.max(1.3,u*2.05));
 if(!info.d)targetMark(k,(q.x-q.left)*mag,(q.y-q.top)*mag,w);
 if(withEdge&&info.d)drawBox(k,g,q,i,m,mag);
 k.scale(u,u);
 const id=pad(groups.indexOf(g)+1)+' / '+(r?r.tr.uid:'ROI'),day='Day '+(i+1);
 function rect(x,y,width,height,fill){k.fillStyle=fill;k.beginPath();k.roundRect(x,y,width,height,6);k.fill()}
 rect(13,13,199,36,'#0a252bdf');
 paintText(k,day,25,32,20,'white',700);
 k.fillStyle='#afc9cb88';k.fillRect(92,22,1,18);
 paintText(k,id,104,32,17,'#d3eee9',600,'left',98);
 if(info.label){
  const width=info.caution?86:68;
  rect(446-width,13,width,36,info.caution?'#493217e8':'#103730ee');
  paintText(k,info.label,446-width/2,32,17,info.caution?'#ffe098':'#adffe6',600,'center');
 }
 const boxWidth=info.d?192:142;
 const base=i?(r&&diameter(g,readAt(r,r.boxes[0]))):info.d;
 const rel=info.d&&base?'D1  '+(100*info.d/base).toFixed(1)+'%':'';
 rect(13,rel?381:401,boxWidth,rel?65:45,'#0b262b');
 paintText(k,info.text,25,rel?402:425,22,info.d?'#ffffff':'#ffdf9f',700,'left',boxWidth-24);
 if(rel)paintText(k,rel,25,429,18,'#a5ffed',600,'left',boxWidth-24);
 k.restore();
 return info
}
async function pictureJpeg(c){
 const dim=Math.min(512,c.width),dest=cv(dim),k=ctx(dest);
 k.fillStyle='#e3edeb';k.fillRect(0,0,dim,dim);k.imageSmoothingQuality='high';k.drawImage(c,0,0,dim,dim);
 const jpeg=await new Promise((res,rej)=>dest.toBlob(b=>b?res(b):rej(Error('无法生成图册预览。请缩小批次。')),'image/jpeg',.93));
 dest.width=1;
 return jpeg
}
// Keep the zoom factor constant along each entire row. It is purely for review.
function contactLayout(g,r,text,rect){
 const W=2616,H=960;
 let span=.36*g.px;
 for(const q of r.boxes){
  for(const [x,y] of getM(q).poly)span=Math.max(span,2.6*Math.abs(x-q.x),2.6*Math.abs(y-q.y));
 }
 const detailSpan=Math.min(g.px,Math.ceil(span));
 const zoom=g.px/detailSpan;
 rect(0,0,W,H,'#fff');
 text(pad(groups.indexOf(g)+1)+'   '+g.name+'    /    '+r.tr.uid,16,34,31,'#0c3537',700,'left',1220);
 text([...new Set(r.boxes.map(q=>getM(q).method))].join('、')+'    ·    全图边长 '+(g.px*g.um).toFixed(1)+' µm    ·    下排中心区域 ×'+zoom.toFixed(2)+'    ·    橙色轮廓需复核',W-16,34,23,'#365d5a',500,'right',1320);
 rect(12,65,W-24,2,'#d8e7e4');
 const base=diameter(g,readAt(r,r.boxes[0]));
 for(let i=0;i<7;i++){
  const x=12+i*372,mid=x+180,q=r.boxes[i],m=getM(q),a=photoNote(g,r,i,m);
  text('Day '+(i+1),mid,93,26,'#123e40',700,'center');
  rect(x,114,360,360,'#f0f5f4');rect(x,482,360,360,'#f0f5f4');
  text(a.text,mid,881,29,'#123737',700,'center');
  const msg='相对 Day 1   '+(100*a.d/base).toFixed(1)+'%';
  text(msg,mid,924,23,'#146b62',600,'center')
 }
 return detailSpan
}
function contact(g,r){
 const c=cv(2616,960),k=ctx(c);
 c.detailSpan=contactLayout(g,r,(...a)=>paintText(k,...a),(x,y,w,h,fill)=>{k.fillStyle=fill;k.fillRect(x,y,w,h)});
 return c
}
function detailBar(g,area){
 const um=+$('ruler').value;
 return um&&[um,500,200,100,50,20,10,5,2,1].find(v=>v<=um&&v/(g.um*area)<=.32)||0
}
function detailOrigin(q,area,W){
 // Position both the scaled image and its overlay from the same subpixel origin.
 return [clamp(q.x-q.left-area/2,0,W-area),clamp(q.y-q.top-area/2,0,W-area)]
}
function fillContact(c,g,r,i,original,q,m){
 const k=ctx(c),x=12+i*372,dim=360,area=c.detailSpan,zoom=dim/area;
 k.save();k.imageSmoothingQuality='high';
 const full=cv(dim),f=ctx(full);f.imageSmoothingQuality='high';f.drawImage(original,0,0,dim,dim);
 scale(full,g);drawBox(f,g,q,i,m,dim/g.px);k.drawImage(full,x,114);full.width=1;
 const close=cv(dim),t=ctx(close),a=photoNote(g,r,i,m);
 const [lx,ly]=detailOrigin(q,area,g.px);
 t.imageSmoothingQuality='high';t.drawImage(original,lx,ly,area,area,0,0,dim,dim);
 stroke(t,m.poly,q.left+lx,q.top+ly,zoom,a.col,2.35);
 scale(close,{px:area,um:g.um},detailBar(g,area));
 k.drawImage(close,x,482);close.width=1;k.restore()
}
// Draw both panels from one native PNG. Keep all annotations outside the image data.
function contactVector(g,r,parts){
 const labels=[],defs=['<clipPath id="square"><rect width="360" height="360"/></clipPath>'],cells=[];
 const scratch=cv(2),k=ctx(scratch);
 function text(value,x,y,h,color,bold=600,align='left',limit=Infinity){
  const anchor={left:'start',center:'middle',right:'end'}[align];
  k.font=bold+' '+h+'px '+picFont;
  const fit=k.measureText(value).width>limit?' textLength="'+limit+'" lengthAdjust="spacingAndGlyphs"':'';
  labels.push('<text x="'+x+'" y="'+(y+.335*h)+'" font-size="'+h+'" fill="'+color+'" font-weight="'+bold+'" text-anchor="'+anchor+'"'+fit+'>'+esc(value)+'</text>')
 }
 function rect(x,y,w,h,fill){
  labels.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>')
 }
 const area=contactLayout(g,r,text,rect),W=g.px,zoom=360/area,f=360/W;
 function svgBar(b){
  if(!b)return '';
  return '<g fill="#fff" stroke="#10201e" stroke-linejoin="round" paint-order="stroke" stroke-width="'+b.border*2.4+'"><text x="'+b.pos+'" y="'+b.ty+'" font-size="'+b.font+'" font-weight="600" text-anchor="middle">'+b.str+'</text><rect x="'+b.x+'" y="'+b.y+'" width="'+b.L+'" height="'+b.t+'" stroke-width="'+b.border*2+'"/></g>'
 }
 for(let i=0;i<7;i++){
  const q=r.boxes[i];
  const m=getM(q),note=photoNote(g,r,i,m),id='D'+(i+1),box=recognition(g,q,i,m),x=12+i*372,[lx,ly]=detailOrigin(q,area,W);
  defs.push('<image id="'+id+'_photo" width="'+W+'" height="'+W+'" xlink:href="data:image/png;base64,'+parts[i]+'"/>');
  const upper='<use xlink:href="#'+id+'_photo" transform="scale('+f+')"/>'+svgBar(scaleGeometry(360,g))+
   '<path d="'+box.path+'" transform="scale('+f+')" stroke="#00ecd3" stroke-width="'+Math.max(1.15/f,W*.0028)+'" fill="none"/>';
  const path=m.poly.map(([u,v],j)=>(j?'L':'M')+((u-q.left-lx)*zoom)+' '+((v-q.top-ly)*zoom)).join('')+'Z';
  const meta=' data-method="'+esc(m.method)+'" data-diameter-um="'+note.d+'"'+(m.circle?' data-radius-px="'+m.circle.r+'" data-fit-support="'+m.circle.support+'"':'');
  const boundary='<g fill="none" stroke-linejoin="round"'+meta+'><title>'+esc(m.method)+' · '+note.d+' µm</title><path d="'+path+'" stroke="#002b29" stroke-opacity=".5" stroke-width="3.75"/><path d="'+path+'" stroke="'+note.col+'" stroke-width="2.35"/></g>';
  const lower='<use xlink:href="#'+id+'_photo" transform="matrix('+[zoom,0,0,zoom,-lx*zoom,-ly*zoom].join(' ')+')"/>'+boundary+svgBar(scaleGeometry(360,{px:area,um:g.um},detailBar(g,area)));
  cells.push('<g id="'+id+'_full" transform="translate('+x+' 114)" clip-path="url(#square)">'+upper+'</g><g id="'+id+'_detail" transform="translate('+x+' 482)" clip-path="url(#square)">'+lower+'</g>')
 }
 return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="180mm" height="'+180*960/2616+'mm" viewBox="0 0 2616 960" xml:space="preserve" font-family="Arial, Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif"><defs>',...defs,'</defs>',...labels,...cells,'</svg>'],{type:'image/svg+xml'})
}
function montageName(g,r){return pad(groups.indexOf(g)+1)+'_'+safe(g.name)+'_'+r.tr.uid+'_七日对照.png'}
async function rowPicture(g,r){
 verifySelection([g],r);
 const c=contact(g,r);
 for(let i=0;i<7;i++){
  const q=r.boxes[i];
  progress('绘制七日对照',r.tr.uid+' · Day '+(i+1),i/7);
  const src=await load(g.files[i]),raw=mkCanvas(src,q,g.px);
  fillContact(c,g,r,i,raw,q,getM(q));raw.width=1
 }
 download(await png(c),montageName(g,r));draw(true)
}

const $=id=>document.getElementById(id),cv=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c},
ctx=c=>c.getContext('2d'),pad=v=>String(v).padStart(2,'0'),rnd=Math.round,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),
pct=v=>rnd(clamp(v,0,1)*100),delay=(ms=10)=>new Promise(r=>setTimeout(r,ms)),
show=(id,on=true)=>$(id).hidden=!on,txt=(id,v)=>$(id).textContent=v,
esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
button=(text,fn,cls='sm')=>{const el=document.createElement('button');el.textContent=text;el.className=cls;el.onclick=fn;return el};
for(let el of document.querySelectorAll('[data-i]')){
 for(let [a,b] of Object.entries({viewBox:'0 0 24 24',stroke:'currentColor',fill:'none','stroke-linecap':'round','stroke-linejoin':'round','stroke-width':'1.75'}))el.setAttribute(a,b);
 el.innerHTML='<use href="#'+el.dataset.i+'"></use>'
}
let staged=[],groups=[],gi=0,review=false,all=false,zoom=true,replaceIndex=-1,toastId=0,cancelled=false,working=false,edit=null,runToken=0;
const cache=new Map(),meta=new WeakMap();
// Random access to page 1 of TIFF / BigTIFF. Read compressed blocks on demand.
// The thumbnail is box-sampled in source coordinates, so no seams from tile rounding.
async function openTileTiff(file) {
  const MiB=1048576, invalid='TIFF 目录或图像块不完整';
  function check(ok, why=invalid){ if(!ok) throw Error(why); }
  let look=new Uint8Array(0), base=-1;
  async function bytes(pos,n){
    check(Number.isSafeInteger(pos) && pos>=0 && Number.isSafeInteger(n) && n>0 && pos<=file.size-n);
    if(pos>=base && pos-base+n<=look.length) return look.subarray(pos-base,pos-base+n);
    // Coalesce small contiguous strips in the same file slice.
    const data=new Uint8Array(await file.slice(pos,pos+Math.max(MiB,n)).arrayBuffer());
    check(data.length>=n);
    if(n<=MiB){ look=data; base=pos; }
    return data.subarray(0,n);
  }
  const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
  const hdr=view(await bytes(0,16)), sig=hdr.getUint16(0), le=sig===0x4949;
  check(le||sig===0x4d4d,'无法识别 TIFF 文件头');
  const u16=(v,p)=>v.getUint16(p,le), u32=(v,p)=>v.getUint32(p,le);
  function u64(v,p){const n=Number(v.getBigUint64(p,le));check(Number.isSafeInteger(n),'BigTIFF 偏移超出安全范围');return n;}
  const version=u16(hdr,2), big=version===43;
  check(version===42 || (big && u16(hdr,4)===8 && u16(hdr,6)===0),'不支持此 TIFF 文件头');
  const ptr=big?u64:u32, word=big?8:4, countBytes=big?8:2, entry=big?20:12;
  const dir=ptr(hdr,word);
  check(dir>=2*word);
  const items=(big?u64:u16)(view(await bytes(dir,countBytes)),0);
  check(items>=1 && items<=8192);
  const table=await bytes(dir+countBytes,entry*items+word), dv=view(table);
  const tags=new Map(), warnings=[];
  for(let p=0;p<entry*items;p+=entry)tags.set(u16(dv,p),p);
  if(ptr(dv,entry*items))warnings.push('多页 TIFF 仅读首页');
  async function values(tag,cap=16){
    if(!tags.has(tag))return [];
    const p=tags.get(tag), typ=u16(dv,p+2), n=ptr(dv,p+4), val=p+4+word;
    const step=({1:1,2:1,3:2,4:4,7:1,16:8})[typ];
    check(step && n>0,'不支持 TIFF 标签类型 '+tag);
    const str=tag===270||tag===306, blob=tag===347;
    check((str||blob)?step===1:([1,3,4,16].includes(typ)&&n<=cap));
    const len=Math.min(cap,n)*step;
    if(blob)check(n<=cap);
    const a=n*step<=word?table.subarray(val,val+len):await bytes(ptr(dv,val),len);
    if(str) return [new TextDecoder().decode(a).split('\0',1)[0]];
    if(blob)return a;
    const b=view(a), read=step===8?u64:step===4?u32:step===2?u16:(v,i)=>v.getUint8(i);
    const out=new Float64Array(n);
    for(let i=0;i<n;i++)out[i]=read(b,i*step);
    return out;
  }
  const scalar=async(t,d)=>(await values(t,1))[0]??d;
  const w=await scalar(256),h=await scalar(257),samples=await scalar(277,1);
  check(w>0 && h>0 && w<=250000 && h<=250000 && w*h<=16000000000,'单页过大或尺寸无效，请分区导出');
  const photo=await scalar(262), bits=await values(258), depth=bits[0], compression=await scalar(259,1), predictor=await scalar(317,1);
  const jpeg=compression===7, extra=samples===4?(await values(338))[0]||0:0;
  check(await scalar(274,1)===1,'请将图像方向转正后另存为 TIFF');
  check(await scalar(284,1)===1 && await scalar(266,1)===1,'分色平面或逆位序 TIFF 请转为交错 RGB');
  check((samples===1 && (photo===0||photo===1)) || ((samples===3||samples===4) && photo===2) || (jpeg && photo===6 && samples===3),'仅支持灰度和 RGB 彩色 TIFF');
  check([8,16].includes(depth) && bits.every(b=>b===depth) && (await values(339)).every(x=>x===1),'仅支持 8 位或 16 位无符号整数 TIFF');
  check([1,5,7,8,32946,32773].includes(compression),'压缩格式不兼容，请使用 LZW、Deflate、PackBits、标准 JPEG 或无压缩 TIFF');
  check([1,2].includes(predictor) && (!jpeg || (depth===8 && samples!==4 && predictor===1)),'不支持此预测编码或 JPEG 通道');
  if(depth===16)warnings.push('16 位按全量程转 8 位供分析及 PNG 显示');
  if(extra===0 && samples===4)warnings.push('仅读前三个 RGB 通道');
  const tiled=tags.has(324);
  const tw=tiled?await scalar(322):w, th=tiled?await scalar(323):Math.min(h,await scalar(278,h));
  check(tw>0 && th>0 && tw<=262144 && th<=262144);
  const cols=Math.ceil(w/tw), rows=Math.ceil(h/th), count=cols*rows;
  check(count<=2097152,'TIFF 块数过多，请用 512 或 1024 像素分块导出');
  const offsets=await values(tiled?324:273,count), sizes=await values(tiled?325:279,count);
  check(offsets.length===count && (sizes.length===count || (!sizes.length && compression===1)));
  const rowBytes=tw*samples*(depth/8);
  if(compression!==1)check(rowBytes*th<=96*MiB,'单个压缩块解压后超过 96 MiB，请另存为分块 TIFF 或无压缩 TIFF');
  const jpgTables=jpeg?await values(347,4*MiB):[];
  const desc=(await values(270,2*MiB))[0]||'';
  const pixels=desc.match(/<(?:[\w.-]+:)?Pixels\b[^>]*>/i)?.[0]||'';
  const attr=k=>pixels.match(new RegExp('\\b'+k+'\\s*=\\s*["\x27]([^"\x27]+)["\x27]','i'))?.[1];
  const exact=(!attr('SizeX')||+attr('SizeX')===w)&&(!attr('SizeY')||+attr('SizeY')===h);
  if(!exact)warnings.push('OME 图幅尺寸不符，请手动标定');
  function pitch(axis){
    const k='PhysicalSize'+axis;
    const unit=(attr(k+'Unit')??'µm').trim().toLowerCase().replace(/&(?:#0*181|#x0*b5|#0*956|#x0*3bc|micro);|μ/g,'µ');
    const v=+attr(k)*({'µm':1,um:1,micron:1,nm:1e-3,mm:1e3,pm:1e-6,m:1e6,cm:1e4})[unit];
    return exact && Number.isFinite(v) && v>0 ? v : null;
  }
  const umX=pitch('X'), umY=pitch('Y'),um=umY||!attr('PhysicalSizeY')?umX:null;
  if(um&&!umY)warnings.push('OME 仅提供横向标定，已按方形像素处理，请确认横纵间距相同');
  if(exact&&!um&&(umX||umY||attr('PhysicalSizeX')||attr('PhysicalSizeY')))warnings.push('OME 标定不全或单位无法识别，请核实方形像素及手动标定');
  check(!(um&&umY && Math.abs(umY/um-1)>.01),'OME 的横纵像素比例不同，请先重采样为方形像素');
  // Date.parse silently normalizes dates such as February 30.
  function stamp(raw=''){
    const value=raw.trim().replace(/^(\d{4}):(\d{2}):(\d{2}) /,'$1-$2-$3T')
      .replace(/^(\d{4}-\d{2}-\d{2})\s+/,'$1T');
    if(!/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(value))return '';
    const day=value.slice(0,10),utc=new Date(day+'T00:00:00Z');
    return Number.isFinite(Date.parse(value))&&Number.isFinite(+utc)&&utc.toISOString().slice(0,10)===day?value:'';
  }
  const acquired=stamp(desc.match(/<(?:[\w.-]+:)?AcquisitionDate\b[^>]*>\s*([^<]+)/i)?.[1]);
  const date=acquired||stamp((await values(306,1024))[0]);
  const dateSource=acquired?'OME AcquisitionDate':'TIFF DateTime';
  function canvas(width,height){
    const c=document.createElement('canvas');c.width=width;c.height=height;
    return c;
  }
  // JPEG-in-TIFF may split quantization and Huffman tables from individual tiles.
  async function jpegBlock(src,nr){
    check(src[0]===255 && src[1]===216,'JPEG 图块缺少文件头');
    const pieces=[src.subarray(0,2)];
    if(jpgTables.length){
      check(jpgTables[0]===255 && jpgTables[1]===216 && jpgTables.at(-2)===255 && jpgTables.at(-1)===217,'JPEG 共享表异常');
      pieces.push(jpgTables.subarray(2,-2));
    }
    let ok=false, adobe=false;
    for(let p=2;p+4<src.length;){
      check(src[p++]===255,'JPEG 图块标记无效');
      while(src[p]===255)p++;
      const type=src[p++], size=src[p]*256+src[p+1];
      if(type===218)break;
      check(size>=2 && p+size<=src.length);
      if(type===238)adobe=true;
      if([192,193,194].includes(type)){
        check(!ok && size>=8 && src[p+2]===8 && src[p+3]*256+src[p+4]===nr && src[p+5]*256+src[p+6]===tw && src[p+7]===samples,'JPEG 图块与 TIFF 尺寸不一致');
        ok=true;
      }
      p+=size;
    }
    check(ok && nr<=16384 && tw<=16384 && tw*nr<=24000000,'JPEG 图块过大或编码不兼容');
    if(photo===2 && !adobe)pieces.push(Uint8Array.of(255,238,0,14,65,100,111,98,101,0,100,0,0,0,0,0));
    pieces.push(src.subarray(2));
    const bm=await createImageBitmap(new Blob(pieces,{type:'image/jpeg'}),{colorSpaceConversion:'none',imageOrientation:'none'});
    const c=canvas(tw,nr);
    try{
      check(bm.width===tw && bm.height===nr);
      const g=c.getContext('2d',{willReadFrequently:true});
      g.drawImage(bm,0,0);
      return g.getImageData(0,0,tw,nr).data;
    }finally{bm.close();c.width=c.height=1;}
  }
  const starts=new Uint32Array(4096), lengths=new Uint16Array(4096), cache=new Map();
  let retained=0;
  function close(){cache.clear();retained=0;look=new Uint8Array(0);base=-1;}
  async function block(index,row,nr){
    const key=index+':'+row+':'+nr;
    if(cache.has(key)){
      const found=cache.get(key);cache.delete(key);cache.set(key,found);return found;
    }
    const need=nr*rowBytes, pos=offsets[index], len=sizes[index];
    check(pos>=2*word && (len===undefined||len>0),'图像中存在空块，请用完整的拼接 TIFF 重新导出');
    if(compression===1)check(len===undefined || len>=(row+nr)*rowBytes);
    else check(len<=112*MiB,'TIFF 压缩块超过内存上限，请改用较小分块');
    const src=await bytes(pos+row*rowBytes,compression===1?need:len);
    let out;
    if(jpeg)out=await jpegBlock(src,nr);
    else {
      const dst=new Uint8Array(need);
      if(compression===1)dst.set(src);
      else if(compression===5)microTIFF.lzw(src,dst,starts,lengths);
      else if(compression===32773)microTIFF.unpack(src,dst);
      else await microTIFF.inflate(src,dst);
      // Keep decoded bytes in source byte order. Only raster() reduces 16-bit samples.
      if(predictor===2){
        if(depth===16){
          const v=view(dst);
          for(let y=0;y<need;y+=rowBytes)for(let i=y+2*samples;i<y+rowBytes;i+=2)
            v.setUint16(i,u16(v,i)+u16(v,i-2*samples),le);
        }else for(let y=0;y<need;y+=rowBytes)for(let i=y+samples;i<y+rowBytes;i++)dst[i]+=dst[i-samples];
      }
      out=dst;
    }
    const cost=out.buffer.byteLength;
    if(cost<=8*MiB && !cache.has(key)){
      while(cache.size && (retained+cost>8*MiB || cache.size>=256)){
        const old=cache.keys().next().value;
        retained-=cache.get(old).buffer.byteLength;cache.delete(old);
      }
      cache.set(key,out);retained+=cost;
    }
    return out;
  }
  function axis(start,span,size){
    const taps=Math.min(4,Math.ceil(span/size)), n=size*taps, pos=new Int32Array(n), to=new Int32Array(n);
    for(let i=0;i<n;i++){pos[i]=start+Math.floor((i+.5)*span/n);to[i]=Math.floor(i/taps);}
    function lower(target){
      let a=0,b=n;
      while(a<b){const m=(a+b)>>>1;if(pos[m]<target)a=m+1;else b=m;}
      return a;
    }
    return {taps,pos,to,lower};
  }
  function region(x,y,sw,sh){
    check([x,y,sw,sh].every(Number.isSafeInteger)&&x>=0&&y>=0&&sw>0&&sh>0&&x+sw<=w&&y+sh<=h,'局部视野超出大图边界');
  }
  async function scan(X,Y,visit,progress){
    const x=X.pos[0],y=Y.pos[0],right=X.pos.at(-1)+1,bottom=Y.pos.at(-1)+1,sh=bottom-y;
    const stripRows=compression===1?Math.max(1,Math.floor(4*MiB/rowBytes)):th;
    let tick=performance.now();
    for(let top=Math.floor(y/th)*th;top<bottom;top+=th){
      const height=tiled?th:Math.min(th,h-top);
      for(let left=Math.floor(x/tw)*tw;left<right;left+=tw){
        const i0=X.lower(left),i1=X.lower(left+tw);
        if(i0===i1)continue;
        const idx=top/th*cols+left/tw;
        for(let row=0;row<height;row+=stripRows){
          const nr=Math.min(stripRows,height-row), offsetY=top+row;
          const j0=Y.lower(offsetY), j1=Y.lower(offsetY+nr);
          if(j0===j1)continue;
          visit(await block(idx,row,nr),left,offsetY,i0,i1,j0,j1);
          if(performance.now()-tick>90){
            if(progress)progress(Math.max(0,Math.min(1,(offsetY-y)/sh)));
            await new Promise(r=>setTimeout(r,0));tick=performance.now();
          }
        }
      }
    }
  }
  async function raster(x,y,sw,sh,ow,oh,progress){
    region(x,y,sw,sh);
    check(ow<=16384 && oh<=16384 && ow*oh<=50000000,'单次读取范围过大，请减小局部视野');
    const X=axis(x,sw,ow), Y=axis(y,sh,oh), k=X.taps*Y.taps;
    const im=new ImageData(ow,oh), rgba=im.data, out=k===1?rgba:new Uint16Array(rgba.length);
    const step=jpeg?4:samples, alpha=samples===4 && extra!==0;
    await scan(X,Y,(data,left,offsetY,i0,i1,j0,j1)=>{
      if(depth===16){
        const v=view(data);
        data=new Uint8Array(v.byteLength/2);
        for(let i=0;i<data.length;i++)data[i]=Math.round(u16(v,2*i)/257);
      }
      for(let j=j0;j<j1;j++){
        const srcRow=((Y.pos[j]-offsetY)*tw-left)*step,destRow=Y.to[j]*ow;
        for(let i=i0;i<i1;i++){
          const p=srcRow+X.pos[i]*step, q=(destRow+X.to[i])*4;
          if(samples===1){
            const gray=photo===0?255-data[p]:data[p];
            out[q]+=gray;out[q+1]+=gray;out[q+2]+=gray;out[q+3]+=255;
          }else if(alpha){
            const a=data[p+3], f=extra===1 && a>0?255/a:1;
            out[q]+=Math.min(255,Math.round(data[p]*f));out[q+1]+=Math.min(255,Math.round(data[p+1]*f));
            out[q+2]+=Math.min(255,Math.round(data[p+2]*f));out[q+3]+=a;
          }else{
            out[q]+=data[p];out[q+1]+=data[p+1];out[q+2]+=data[p+2];out[q+3]+=255;
          }
        }
      }
    },progress);
    if(k!==1)for(let j=0;j<out.length;j++)rgba[j]=out[j]/k;
    const c=canvas(ow,oh);
    c.getContext('2d',{willReadFrequently:true}).putImageData(im,0,0);
    if(progress)progress(1);
    return c;
  }
  function thumb(maxSide,progress){
    check(Number.isFinite(maxSide)&&maxSide>=1&&maxSide<=4096,'预览最长边应在 1–4096 像素内');
    const scale=Math.min(1,maxSide/Math.max(w,h));
    return raster(0,0,w,h,Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)),progress);
  }
  const originalReason=samples!==1 && samples!==3?'多余通道或透明通道不能无损另存为灰度或 RGB':jpeg?'JPEG 压缩的 TIFF 无法保证还原原始采样值':'';
  // One contiguous, uncompressed OME-TIFF strip. Preserve source endianness,
  // sample depth and photometric interpretation, even for WhiteIsZero.
  async function original(x,y,sw,sh,pitchOverride){
    region(x,y,sw,sh);
    check(!originalReason,originalReason);
    check(sw*sh<=32000000,'原始裁图过大，请减小视野');
    if(pitchOverride!=null)check(Number.isFinite(pitchOverride) && pitchOverride>0,'原图标定值无效');
    const dx=pitchOverride??um,dy=pitchOverride??umY??dx;
    const bpp=samples*depth/8, raw=new Uint8Array(sw*sh*bpp);
    await scan(axis(x,sw,sw),axis(y,sh,sh),(data,left,offsetY,i0,i1,j0,j1)=>{
      for(let j=j0;j<j1;j++){
        const start=((y+j-offsetY)*tw+x+i0-left)*bpp;
        raw.set(data.subarray(start,start+(i1-i0)*bpp),(j*sw+i0)*bpp);
      }
    });
    const calibration=dx && dy?' PhysicalSizeX="'+dx+'" PhysicalSizeXUnit="&#181;m" PhysicalSizeY="'+dy+'" PhysicalSizeYUnit="&#181;m"':'';
    const when=acquired.includes('T')?'<AcquisitionDate>'+acquired+'</AcquisitionDate>':'';
    const xml='<?xml version="1.0" encoding="UTF-8"?>'+
      '<OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2016-06"><Image ID="Image:0">'+when+
      '<Pixels ID="Pixels:0" DimensionOrder="XYCZT" SizeX="'+sw+'" SizeY="'+sh+'" SizeC="'+samples+
      '" SizeZ="1" SizeT="1" Type="uint'+depth+'" BigEndian="'+(!le)+'" Interleaved="true"'+calibration+'>'+
      '<Channel ID="Channel:0:0" SamplesPerPixel="'+samples+'"/><TiffData IFD="0" PlaneCount="1"/></Pixels></Image></OME>\0';
    const fields=[
      [256,4,[sw]],[257,4,[sh]],[258,3,Array(samples).fill(depth)],[259,3,[1]],[262,3,[photo]],
      [270,2,new TextEncoder().encode(xml)],[273,4,[0]],[277,3,[samples]],[278,4,[sh]],[279,4,[raw.length]],[284,3,[1]]
    ];
    if(dx && dy){
      // X/Y resolution in px/cm for readers that do not interpret OME XML.
      function resolution(umValue){
        const value=1e4/umValue, den=Math.min(1000000,Math.floor(0xffffffff/value)), num=Math.round(den*value);
        check(den>=1 && num>=1 && num<=0xffffffff,'标定值超出 TIFF 分辨率范围');
        return [num,den];
      }
      fields.push([282,5,resolution(dx)],[283,5,resolution(dy)],[296,3,[3]]);
      fields.sort((a,b)=>a[0]-b[0]);
    }
    let end=8+2+fields.length*12+4;
    for(const field of fields){
      const [,type,a]=field,bytes=a.length*(type===2?1:type===3?2:4);
      if(bytes>4){field[3]=end;end+=bytes+(bytes%2);}
    }
    const head=new DataView(new ArrayBuffer(end));
    const put16=(at,n)=>head.setUint16(at,n,le), put32=(at,n)=>head.setUint32(at,n,le);
    put16(0,sig);put16(2,42);put32(4,8);put16(8,fields.length);
    fields.forEach(([tag,type,a,off],i)=>{
      const p=10+12*i;
      put16(p,tag);put16(p+2,type);put32(p+4,type===5?1:a.length);
      if(off)put32(p+8,off);
      if(tag===273){put32(p+8,end);return;}
      const start=off??p+8;
      if(type===2)new Uint8Array(head.buffer,start,a.length).set(a);
      else if(type===3)a.forEach((v,j)=>put16(start+2*j,v));
      else a.forEach((v,j)=>put32(start+4*j,v));
    });
    return new Blob([head.buffer,raw],{type:'image/tiff'});
  }
  return {w,h,um,umX,umY,date,dateSource:date?dateSource:"",depth,tiled,big,compression,warning:warnings.join('，'),thumb,read:(x,y,a,b)=>raster(x,y,a,b,a,b),original,originalReason,close};
}

// Coordinates are native pixels. Never resample a source image for measurement.
const Scene = (()=>{
 const {round,min,max,hypot,abs,floor,cos,sin}=Math,deg=Math.PI/180;
 function plane(reader,canvas,step){
  const w=round(reader.w/step),h=round(reader.h/step),c=cv(w,h),k=ctx(c);
  if(min(w,h)<12)throw Error('拼接图过于狭长，请分成数段后分析。');
  k.imageSmoothingQuality='high';k.drawImage(canvas,0,0,w,h);
  const p=k.getImageData(0,0,w,h).data,g=new Float32Array(w*h),a=new Float32Array(g.length);
  for(let i=0;i<g.length;i++)g[i]=(p[i*4]+2*p[i*4+1]+p[i*4+2])*.25;
  c.width=1;
  // Signed local contrast removes the illumination ramp and limits stitch lines.
  const d=clamp(round(43/step),2,10);
  for(let y=d;y<h-d;y++)for(let x=d;x<w-d;x++){
   const i=y*w+x;
   const dx=(g[i-d]+g[i+d])*.5-g[i],dy=(g[i-w*d]+g[i+w*d])*.5-g[i];
   a[i]=clamp((dx+dy)*.5,-42,42)
  }
  return {a,w,h,step}
 }
 // Matched sparse samples on both sides, normalized over real overlap only.
 function samples(f,x,y,length,N){
  const {a,w,h}=f,step=length/N,A=[];
  let sum=0,n=0;const quadrants=[0,0,0,0];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const u=round(x+(i+.5-N/2)*step),v=round(y+(j+.5-N/2)*step);
   if(u<2||v<2||u>=w-2||v>=h-2)continue;
   const value=a[u+v*w];n++;sum+=value*value;
   if(abs(value)<1)continue;
   quadrants[(i>=N/2?1:0)+(j>=N/2?2:0)]++;
   A.push(u-x,v-y,value);
  }
  return {v:Float32Array.from(A),rms:Math.sqrt(sum/max(1,n)),ok:n>N*N*.48&&A.length>n*.28&&quadrants.filter(q=>q>n*.02).length>=3}
 }
 function score(s,b,x,y,t){
  const {w,h,a}=b,C=cos(t),S=sin(t),v=s.v;
  let dot=0,U=0,V=0,n=0;
  for(let i=0;i<v.length;i+=3){
   const u=round(x+C*v[i]-S*v[i+1]),j=round(y+S*v[i]+C*v[i+1]);
   if(u<2||j<2||u>=w-2||j>=h-2)continue;
   const p=v[i+2],q=a[j*w+u];
   n++;dot+=p*q;U+=p*p;V+=q*q
  }
  return !n||!U||n*3<v.length*.52||V<4*n? -1 : dot/Math.sqrt(U*V)*Math.sqrt(3*n/v.length)
 }
 function predict(A,B,p,t){
  const x=p.x-A.w/2,y=p.y-A.h/2;
  return {x:B.w/2+t.x+cos(t.a)*x-sin(t.a)*y,y:B.h/2+t.y+sin(t.a)*x+cos(t.a)*y}
 }
 function combine(p,q){
  return {a:p.a+q.a,x:q.x+p.x*cos(q.a)-p.y*sin(q.a),y:q.y+p.y*cos(q.a)+p.x*sin(q.a),score:min(p.score,q.score)}
 }
 function rigid(A,B){
  let T={score:-1,a:0,x:0,y:0},ambiguous=false;
  for(let i=0;i<A.planes.length;i++){
   const f=A.planes[i],b=B.planes[i],step=f.step,L=min(f.w,f.h)*.92;
   const sample=samples(f,f.w/2-.5,f.h/2-.5,L,[25,32,41,47][i]);
   if(!sample.ok||sample.rms<1.6)return null;
   const ref=T,dist=!i?floor(L*.36):i===1?6:5,angles=!i?5:3,da=[3,1,.34,.11][i]*deg;
   const peaks=[];T={score:-1};
   for(let k=-angles;k<=angles;k++){
    const a=ref.a+k*da;
    for(let dy=-dist;dy<=dist;dy++)for(let dx=-dist;dx<=dist;dx++){
     const x=round(ref.x/step)+dx,y=round(ref.y/step)+dy;
     const q=score(sample,b,b.w/2-.5+x,b.h/2-.5+y,a);
     if(!i&&q>.28)peaks.push([x,y,q]);
     if(q>T.score)T={x:x*step,y:y*step,a,score:q}
    }
   }
   if(!i)ambiguous=peaks.some(([x,y,q])=>q>T.score-.045&&hypot(x-T.x/step,y-T.y/step)>L*.15);
   if(T.score<.13)return null
  }
  return T.score>=(ambiguous?.55:.205)?T:null
 }
 const identity=()=>({x:0,y:0,a:0,score:1});
 // Low-contrast sequences may retain object constellations even if the
 // pixel texture changes. Reuse the normal tracker on analysis-only copies.
 function landmarks(A,B){
  if(!A.land||!B.land)return null;
  const t=Tracker.register(A.land,B.land);
  if(!t.ok||t.count<5||t.quality<3||t.score<.57)return null;
  return {a:t.a,x:t.x*A.land.s,y:t.y*A.land.s,score:t.score*.78,feature:true}
 }
 function constellation(F,G,p,q,L,angle){
  if(!F.land||!G.land)return null;
  const a=F.land,b=G.land;
  const src={w:a.w,h:a.h,a:a.feat},dst={w:b.w,h:b.h,a:b.feat};
  // Use foreground energy but count missed structures too.
  const C=cos(angle),S=sin(angle),span=min(125,L*.36/a.s),step=max(1,round(span/32));
  const x=p.x/a.s-.5,y=p.y/a.s-.5,u=q.x/b.s-.5,v=q.y/b.s-.5;
  let top=-1,ox=0,oy=0;
  const r=clamp(round(span*.14),3,12);
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
   let xx=0,xy=0,yy=0,count=0;
   for(let j=-span;j<=span;j+=step)for(let i=-span;i<=span;i+=step){
    const X=round(x+i),Y=round(y+j),U=round(u+C*i-S*j)+dx,V=round(v+S*i+C*j)+dy;
    if(X<0||X>=src.w||Y<0||Y>=src.h||U<0||U>=dst.w||V<0||V>=dst.h)continue;
    const h=src.a[Y*src.w+X],k=dst.a[V*dst.w+U];
    xx+=h*h;yy+=k*k;xy+=h*k;count++
   }
   if(min(xx,yy)<.0012*count||count<500)continue;
   const c=xy/Math.sqrt(xx*yy)-.055*(dx*dx+dy*dy)/(r*r);
   if(c>top){top=c;ox=dx;oy=dy}
  }
  return top>=.53?{x:q.x+ox*b.s,y:q.y+oy*b.s,rms:9,confidence:top*.87}:null
 }
 async function path(stack,update){
  const T=[identity()],a=stack[0];
  for(let i=1;i<7;i++){
   update(i);await delay(1);
   const direct=rigid(a,stack[i])||landmarks(a,stack[i]);
   let use=direct;
   if(i>1&&(!direct||direct.score<.68)){
    const link=rigid(stack[i-1],stack[i])||landmarks(stack[i-1],stack[i]),chain=link&&combine(T[i-1],link);
    if(chain&&(!direct||direct.score<.4&&link.score>direct.score+.14))use=chain;
    if(direct&&chain&&hypot(direct.x-chain.x,direct.y-chain.y)>.09*min(a.w,a.h)&&abs(direct.score-link.score)<.13)use=null
   }
   if(!use)throw Error('Day '+(i+1)+' 缺乏可靠的整体对应。可用“逐日定位”在七张图上分别点同一处，再做局部追踪。');
   T.push(use)
  }
  return T
 }
 function patch(F,G,p,q,length,angle){
  const f=F.planes.at(-1),g=G.planes.at(-1),z=f.step;
  const L=min(.75*length/z,310),u=p.x/z-.5,v=p.y/z-.5;
  if(L<18)return null;
  const s=samples(f,u,v,L,17);
  if(!s.ok||s.rms<2.15)return null;
  let xm=q.x/z-.5,ym=q.y/z-.5,best=-1;
  const radius=clamp(round(L*.083),3,16);
  for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
   const x=q.x/z-.5+i,y=q.y/z-.5+j;
   const c=score(s,g,x,y,angle)-.038*(i*i+j*j)/(radius*radius);
   if(c>best){best=c;xm=x;ym=y}
  }
  const check=samples(f,u,v,L,28);if(!check.ok)return null;
  let confidence=score(check,g,xm,ym,angle),fx=xm,fy=ym;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const x=xm+i*.5,y=ym+j*.5,c=score(check,g,x,y,angle);
   if(c>confidence){confidence=c;fx=x;fy=y}
  }
  if(!Number.isFinite(confidence)||confidence<.22)return null;
  return {x:(fx+.5)*z,y:(fy+.5)*z,confidence,rms:s.rms}
 }
 function axis(w,L,spacing){
  const n=Math.ceil((w-L)/spacing);
  if(n===0)return [w/2];
  return Array.from({length:n+1},(_,i)=>L/2+(w-L)*i/n)
 }
 async function locate(stack,side,px,limit,anchors,manual,update){
  const A=stack[0],L=min(side,...stack.map(q=>min(q.w,q.h)));
  if(L<px)throw Error('局部视野不足以容纳所选正方形，请核对 µm/像素或减小边长。');
  const windowAt=(day,p,confidence)=>({x:clamp(round(p.x-L/2),0,stack[day].w-L),y:clamp(round(p.y-L/2),0,stack[day].h-L),w:L,h:L,confidence});
  if(manual){
   if(anchors.length!==7||!Array.from(anchors).every(Boolean))throw Error('请在七张预览中各点击一次相同位置。');
   return {frames:[{rects:anchors.map((p,j)=>windowAt(j,p,null))}],tested:1,shared:1,mode:'逐日定位'}
  }
  const motion=await path(stack,i=>update('全图配准 · Day '+(i+1),i/13));
  const grid=anchors.slice(),spacing=max(L-px-60,L*.39);
  if(!grid.length){
   const xs=axis(A.w,L,spacing),ys=axis(A.h,L,spacing);
   if(xs.length*ys.length>6000||L/A.planes.at(-1).step<26)throw Error('这张图太大，预览无法区分局部细节。请选择“逐日定位”，或按同一范围分区导出。');
   for(const y of ys)for(const x of xs)grid.push({x,y})
  }
  const candidates=[];
  for(const [n,p] of grid.entries()){
   if(n%8===0){update('筛查共同视野 '+(n+1)+' / '+grid.length,.5+.48*n/grid.length);await delay(1)}
   const rects=[windowAt(0,p,1)],strength=[];let prev=p,rms=0;
   for(let i=1;i<7;i++){
    const B=stack[i],expected=predict(A,B,p,motion[i]);
    if(min(expected.x,expected.y,B.w-expected.x,B.h-expected.y)<L*.27)break;
    let target=patch(A,B,p,expected,L,motion[i].a);
    if(i>1&&(!target||target.confidence<.48)){
     const adjacent=patch(stack[i-1],B,prev,expected,L,motion[i].a-motion[i-1].a);
     if(adjacent&&(!target||adjacent.confidence>target.confidence+.09))target=adjacent
    }
    if(!target)target=constellation(stack[i-1],B,prev,expected,L,motion[i].a-motion[i-1].a);
    if(!target)break;
    prev=target;rects.push(windowAt(i,target,target.confidence));strength.push(target.confidence);rms+=target.rms
   }
   if(rects.length===7){
    const score=.5*min(...strength)+.5*strength.reduce((a,b)=>a+b)/6;
    candidates.push({rects,p,score,quality:score*(.55+.45*min(1,rms/96))})
   }
  }
  if(!candidates.length)throw Error('未找到 7 张图都能确认的局部区。请试用“逐日定位”圈定共同位置，或核实照片是否为同一孔。');
  const shared=candidates.length,frames=[];
  while(frames.length<limit&&candidates.length){
   const quality=q=>anchors.length?1:q.quality*(.57+.43*min(1,...frames.map(t=>hypot(t.p.x-q.p.x,t.p.y-q.p.y)/L)));
   let i=0;for(let j=1;j<candidates.length;j++)if(quality(candidates[j])>quality(candidates[i]))i=j;
   frames.push(candidates.splice(i,1)[0])
  }
  return {frames,motion,tested:grid.length,shared,mode:anchors.length?'首图选区':'自动筛查'}
 }
 function prepare(stack){
  const size=max(...stack.map(s=>max(s.w,s.h)));
  const steps=[size/112,size/300,size/760,max(1,...stack.map(s=>s.w/s.small.width))];
  for(let s of stack){
   s.planes=steps.map(z=>plane(s,s.small,z));
   if(stack.every(q=>q.w===s.w&&q.h===s.h)&&min(s.w,s.h)>=size*.16){
    const c=s.small;
    s.land=Tracker.inspect(c.width,c.height,ctx(c).getImageData(0,0,c.width,c.height).data);
    s.land.s=size/480;delete s.land.raw;delete s.land.tex
   }
  }
 }
 return {prepare,locate}
})();

// Source objects are shared across overlapping windows. Only local raster files
// enter the native-resolution tracking, editing and export pipeline.
const tiffName=f=>/\.(?:tiff?|btf|tf8|bigtiff)$/i.test(f.name);
// Inspect headers before a browser bitmap is allocated. Width and height here
// are stored dimensions. The first decode establishes display orientation.
async function photoHeader(file){
 if(file.size>150*1024**2)throw Error('图片超过 150 MiB，请改用分块 TIFF 或 BigTIFF。');
 const invalid=()=>{throw Error('无法识别图片头，请核对格式或重新导出原图。')};
 const first=async n=>new DataView(await file.slice(0,n).arrayBuffer());
 let d=await first(4096),w,h,warning='';
 if(d.byteLength<24)invalid();
 const a=(i)=>d.getUint8(i),u=(i,le=false)=>d.getUint16(i,le),v=(i,le=false)=>d.getUint32(i,le);
 if(v(0)===0x89504e47&&v(4)===0x0d0a1a0a&&v(8)===13&&v(12)===0x49484452){
  w=v(16);h=v(20);
  if(d.byteLength<58)invalid();
  if(a(24)===16)warning='16 位 PNG 按浏览器解码为 8 位。保留原位深请提供 TIFF。';
  for(let i=33;i+8<=d.byteLength;i+=12+v(i)){
   if(i+v(i)+24>file.size)invalid();
   if(v(i+4)===0x6163544c)throw Error('请将动画 PNG 另存为单张静态图片。');
   if(v(i+4)===0x49444154)break
  }
 }else if(u(0)===0xffd8){
  // Skip APP / EXIF / ICC segments by length up to a bounded header size.
  for(let i=2;!w&&i<file.size;){
   if(i+10>d.byteLength&&file.size>d.byteLength&&d.byteLength<4194304)d=await first(4194304);
   if(i+10>d.byteLength||a(i++)!==255)invalid();
   while(i<d.byteLength&&a(i)===255)i++;
   if(i+8>d.byteLength)invalid();
   const tag=a(i++),length=u(i);
   if(tag===0xd9||tag===0xda||length<2||i+length>file.size)invalid();
   if(tag>=0xc0&&tag<=0xcf&&![0xc4,0xc8,0xcc].includes(tag)){
    if(length<8)invalid();
    w=u(i+5);h=u(i+3);break
   }
   i+=length
  }
 }else if(u(0)===0x424d&&d.byteLength>=26){
  if(v(14,true)===12){w=u(18,true);h=u(20,true)}
  else if(v(14,true)>=40){w=d.getInt32(18,true);h=Math.abs(d.getInt32(22,true))}
 }else if(v(0)===0x52494646&&v(8)===0x57454250&&d.byteLength>=30){
  if(v(12)===0x56503858){
   if(a(20)&2)throw Error('请将动态 WebP 另存为单张静态图片。');
   w=1+u(24,true)+65536*a(26);h=1+u(27,true)+65536*a(29)
  }else if(v(12)===0x5650384c&&a(20)===0x2f){
   const bits=v(21,true);w=1+(bits&16383);h=1+((bits>>>14)&16383)
  }else if(v(12)===0x56503820&&a(23)===157&&u(24)===0x012a){
   w=u(26,true)&16383;h=u(28,true)&16383
  }
 }
 if(!(w>0&&h>0))invalid();
 if(w*h>84000000||Math.max(w,h)>32000)throw Error('图片超过 8400 万像素或单边超过 32000 px，请改用分块 TIFF。');
 return {w,h,warning}
}
let photoQueue=Promise.resolve();
async function photoSource(file){
 const {w,h,warning}=await photoHeader(file);
 // Use the same decoded orientation for overview, local read and export.
 // Keep at most one browser bitmap alive, including while previews refresh.
 function withImage(draw){
  const run=photoQueue.then(async()=>{
   const image=await createImageBitmap(file,{imageOrientation:'from-image'});
   try{
    if(!((image.width===w&&image.height===h)||(image.width===h&&image.height===w)))throw Error('图片头与解码尺寸不一致。');
    src.w=image.width;src.h=image.height;
    const info=meta.get(file);
    if(info){info.width=src.w;info.height=src.h}
    return draw(image)
   }finally{image.close()}
  });
  photoQueue=run.then(()=>{},()=>{});
  return run
 }
 const src={w,h,warning,date:'',um:null,close(){},
  read(x=0,y=0,a,b){return withImage(image=>{
   a??=src.w;b??=src.h;
   if(x<0||y<0||a<1||b<1||x+a>src.w||y+b>src.h)throw Error('局部视野超出图片范围。');
   const c=cv(a,b),k=ctx(c);k.imageSmoothingEnabled=false;k.drawImage(image,-x,-y);return c
  })},
  thumb(side){return withImage(image=>{
   const scale=Math.min(1,side/Math.max(src.w,src.h)),c=cv(Math.max(1,rnd(src.w*scale)),Math.max(1,rnd(src.h*scale)));
   const k=ctx(c);k.imageSmoothingQuality='high';k.drawImage(image,0,0,c.width,c.height);return c
  })}
 };
 return src
}
const sourcePromises=new WeakMap();
async function mosaicSource(file){
 if(sourcePromises.has(file))return sourcePromises.get(file);
 const job=(async()=>{
  const src=tiffName(file)?await openTileTiff(file):await photoSource(file);
  meta.set(file,{date:src.date||'',dateSource:src.dateSource||'',um:src.um,umX:src.umX,umY:src.umY,warning:src.warning||'',width:src.w,height:src.h});
  src.file=file;return src
 })();
 sourcePromises.set(file,job);
 try{return await job}catch(e){sourcePromises.delete(file);throw Error(file.name+'　'+e.message)}
}
let large=false,scene=null,anchors=[],pickDay=0,plan=null;
function resetMap(){
 anchors=[];pickDay=0;plan=null;show('sceneView',false);
 if(scene){for(const s of scene){s.close();delete s.small;delete s.planes;delete s.land}scene=null}
 $('sceneChips').replaceChildren()
}
function sceneMode(on){
 if(working||large===on)return;
 if(on&&(staged.length>1||staged.some(g=>g.files.some(f=>f.inPptx))))return toast('请先清空批量输入或 PPTX，再切换到拼接大图并导入 7 张原图。');
 if(on&&groups.length&&!askReset())return;
 if(!on&&staged.length&&!confirm('退出大图模式会清空这组大图及分析结果，继续吗？'))return;
 if(!on&&staged.length){staged=[];$('fallback').value=''}
 tileRevision++;groups=[];gi=0;review=false;all=false;show('staging');
 resetMap();large=on;cache.clear();stage()
}
function syncMode(){
 for(const [id,on] of [['normalMode',!large],['largeMode',large]]){
  $(id).classList.toggle('chosen',on);$(id).setAttribute('aria-pressed',String(on))
 }
 txt('modeInfo',large?'每次导入同一孔、同一倍率的 7 张已拼接图。优先使用分块 TIFF / BigTIFF。':'常规 4× / 10× 明场照片或 PPTX');
 show('bigPanel',large);show('folderBtn',!large);
 txt('dropTitle',large?'拖入 7 张拼接大图':'将图片或 PPTX 拖到这里');
 txt('dropHint',large?'先定位重叠区域，再从源文件按原像素裁取。支持 TIFF、BigTIFF。其他格式限 8400 万像素、单边 32000 px、150 MiB。':'支持 TIFF、PNG、JPG、BMP、WebP 及规则排版的 PPTX');
 txt('selectText',large?'选择拼接大图':'选择照片或 PPTX');
 $('edge').disabled=large;
 if(large)$('edge').value='skip';
 if(!large)return;
 const files=staged[0]?.files||[],done=groups.length>0,mode=$('regionMode').value;
 txt('stageTitle',done?'大图 · 已精查 '+groups.length+' 个局部视野':'拼接大图　'+files.length+' / 7');
 txt('intro','每个时间点一张大图。请选择同一倍率和像素间距，允许画布宽高不同。排序后请核对 Day 1 至 Day 7。');
 txt('runText',done?'重新分析大图':'定位并分析');
 $('showScene').disabled=files.length!==7;txt('showScene',$('sceneView').hidden?'查看大图':'收起大图');
 show('reviseScene',done);$('regionMode').disabled=done;$('maxFields').disabled=done;
 show('capLabel',mode==='auto');show('clearPins',mode!=='auto'&&!done);
 txt('pinHint',done?plan.mode+' · 检查 '+plan.tested+' 区，匹配 '+plan.shared+' 区，精查 '+groups.length+' 区。排名限于精查范围。':mode==='auto'?'自动寻找共同区域。精查范围更大时耗时增加。':mode==='pin'?'点 Day 1 图添加局部中心，再点同处删除。可指定 1–24 处。':'按顺序在每张图点击同一处地标。已定位 '+anchors.filter(Boolean).length+' / 7。');
}
// Matching thumbnails or reduced grayscale samples alone cannot establish duplication.
// Compare decoded native pixels in bounded strips only when the previews match.
async function sameImage(a,b){
 if(a===b)return true;
 const A=a.inPptx?await load(a):await mosaicSource(a);
 let B;try{B=b.inPptx?await load(b):await mosaicSource(b)}catch(e){if(A.read)A.close();throw e}
 const w=A.w??A.width,h=A.h??A.height;
 if(w!==(B.w??B.width)||h!==(B.h??B.height)){if(A.read)A.close();if(B.read)B.close();return false}
 const sw=Math.min(w,8192),sh=Math.min(4096,Math.floor(4194304/sw));
 async function pixels(src,x,y,width,height){
  const c=src.read?await src.read(x,y,width,height):src;
  try{return ctx(c).getImageData(src.read?0:x,src.read?0:y,width,height).data}
  finally{if(src.read)c.width=1}
 }
 try{
  for(let y=0;y<h;y+=sh)for(let x=0;x<w;x+=sw){
   if(cancelled)throw Error('已取消');
   const width=Math.min(sw,w-x),height=Math.min(sh,h-y);
   const u=await pixels(A,x,y,width,height),v=await pixels(B,x,y,width,height);
   const p=new Uint32Array(u.buffer),q=new Uint32Array(v.buffer);
   for(let i=0;i<p.length;i++)if(p[i]!==q[i])return false
  }
  return true
 }finally{if(A.read)A.close();if(B.read)B.close()}
}
function completeInput(files){return files?.length===7&&Array.from(files).every(Boolean)}
async function readScene(files){
 if(!completeInput(files))throw Error('请添加 7 张同一孔的拼接大图。');
 if(scene&&scene.every((s,i)=>s.file===files[i]))return;
 resetMap();const stack=[];
 try{
 for(let i=0;i<7;i++){
  const source=await mosaicSource(files[i]),report=v=>progress('读取拼接图','Day '+(i+1)+' / 7 · '+source.w+' × '+source.h+' px',(i+v)/7);
  report(0);await delay(2);
  try{source.small=await source.thumb(1728,report);stack.push(source)}
  catch(e){throw Error('Day '+(i+1)+' · '+files[i].name+'　'+e.message)}
  finally{source.close()}
 }
 const keys=[];
 for(const s of stack){
  const a=s.small,bytes=ctx(a).getImageData(0,0,a.width,a.height).data;
  for(let j=0;j<keys.length;j++){
   const x=keys[j];
   if(stack[j].w===s.w&&stack[j].h===s.h&&x.length===bytes.length&&bytes.every((e,i)=>e===x[i])&&await sameImage(stack[j].file,s.file))
    throw Error('Day '+(j+1)+' 与 Day '+(keys.length+1)+' 在 8 位分析图上完全相同，请检查重复输入及原图位深。')
  }
  keys.push(bytes)
 }
 }catch(e){for(const source of stack)delete source.small;throw e}
 scene=stack;
 $('dayPick').replaceChildren();stack.forEach((s,i)=>$('dayPick').add(new Option('Day '+(i+1),i)));
 $('dayPick').value='0'
}
function fieldSize(um,px){
 return Math.max(px,Math.min(5300,Math.max(1024,rnd(2650/um),rnd(px*1.72))))
}
function paintMap(day=pickDay,output=false,scope=groups){
 if(!scene)return;
 const s=scene[day],base=s.small,c=output?cv(base.width,base.height):$('sceneMap');
 c.width=base.width;c.height=base.height;const k=ctx(c),sx=c.width/s.w,sy=c.height/s.h;
 k.drawImage(base,0,0);k.save();
 const line=Math.max(2,Math.max(c.width,c.height)/570);
 function box(q,n,color){
  const x=q.x*sx,y=q.y*sy,w=q.w*sx,h=q.h*sy;
  k.lineWidth=line+2;k.strokeStyle='#122628c9';k.strokeRect(x,y,w,h);
  k.lineWidth=line;k.strokeStyle=color;k.strokeRect(x,y,w,h);
  const size=clamp(line*7,13,23);
  k.fillStyle='#142e33';k.fillRect(x,y,size*2.35,size*1.34);
  paintText(k,n,x+size*.2,y+size*.69,size,color,700)
 }
 if(plan){
  scope.forEach(g=>box(g.files[day].rect,'R'+pad(groups.indexOf(g)+1),selected(g).length?'#7dffda':'#f5d095'));
  for(const g of scope)for(const r of selected(g)){
   const q=r.boxes[day];if(!eligible(q))continue;const o=g.files[day].rect;
   const x=(q.x+o.x)*sx,y=(q.y+o.y)*sy;
   k.lineWidth=line;k.strokeStyle='#0a2f37';k.beginPath();k.arc(x,y,line*3,0,2*Math.PI);k.stroke();
   k.lineWidth=line*.61;k.strokeStyle='#69fff2';k.stroke()
  }
 }else{
  const um=scene.find(q=>q.um)?.um||+$('fallback').value,px=um?rnd(+$('side').value/um):0,L=Math.min(um?fieldSize(um,px):Math.min(s.w,s.h)*.25,...scene.map(q=>Math.min(q.w,q.h)));
  const manual=$('regionMode').value==='manual';
  if(manual||day===0)anchors.forEach((p,i)=>{
   if(!p||manual&&i!==day)return;
   box({x:clamp(p.x-L/2,0,s.w-L),y:clamp(p.y-L/2,0,s.h-L),w:L,h:L},manual?'D'+(i+1):'P'+pad(i+1),'#7dffda')
  })
 }
 k.restore();if(output)return c;
 $('dayPick').value=String(day);
 txt('sceneHead',s.w+' × '+s.h+' px　'+(s.um?s.um.toFixed(5)+' µm/px':'请确认手动标定'));
 txt('sceneInfo',plan?'点击下方区域编号查看对应目标。青色框内有入选目标。':s.file.name);
 const chips=$('sceneChips');chips.replaceChildren();
 if(plan)groups.forEach((g,i)=>chips.append(button(g.name+' · '+g.full.length+' 球',()=>{gi=i;boardView=false;review=!g.full.length;zoneFilter='';all=true;draw();$('results').scrollIntoView({block:'start'})},'sm '+(g.full.length?'':'dim'))));
 syncMode()
}
function displayScene(){
 return task('准备大图',async()=>{await readScene(staged[0]?.files);show('sceneView');paintMap()})
}
$('reviseScene').onclick=()=>{
 if(working||!askReset())return;
 tileRevision++;groups=[];gi=0;cache.clear();plan=null;pickDay=0;review=false;all=false;
 show('staging');show('sceneView');stage();paintMap();window.scrollTo(0,0)
};
$('normalMode').onclick=()=>sceneMode(false);$('largeMode').onclick=()=>sceneMode(true);
$('regionMode').onchange=()=>{anchors=[];pickDay=0;syncMode();if(staged[0]?.files.length===7)displayScene()};
$('showScene').onclick=()=>{if($('sceneView').hidden)return displayScene();show('sceneView',false);syncMode()};
$('dayPick').onchange=()=>{pickDay=+$('dayPick').value;paintMap()};
$('clearPins').onclick=()=>{anchors=[];pickDay=0;paintMap();syncMode()};
$('sceneMap').onclick=e=>{
 if(!scene||working||plan)return;
 const mode=$('regionMode').value;
 if(mode==='auto')return toast('如要手选位置，请先选择“首图指定多个区域”或“逐日定位”。');
 const s=scene[pickDay],b=$('sceneMap').getBoundingClientRect();
 const p={x:rnd((e.clientX-b.left)*s.w/b.width),y:rnd((e.clientY-b.top)*s.h/b.height)};
 if(mode==='pin'){
  if(pickDay!==0)return toast('在 Day 1 指定区域，其他日期自动匹配。');
  const i=anchors.findIndex(q=>Math.hypot(q.x-p.x,q.y-p.y)<s.w*13/b.width);
  if(i>=0)anchors.splice(i,1);else if(anchors.length<24)anchors.push(p);else toast('一次最多指定 24 个位置。')
 }else {anchors[pickDay]=p;if(pickDay<6)pickDay++}
 paintMap()
};
async function bigSources(){
 const files=staged[0].files,mode=$('regionMode').value;
 await readScene(files);
 const conf=config(staged[0],true);
 if(mode!=='auto'&&!anchors.filter(Boolean).length){show('sceneView');paintMap();throw Error('请先在拼接图中点击要查看的区域，再开始分析。')}
 const L=fieldSize(conf.um,conf.px);
 const report=(msg,v)=>progress('定位共同视野',msg,v);
 report('分析全图亮度与结构',0);await delay(5);
 let next;
 try{
  if(mode!=='manual')Scene.prepare(scene);
  next=await Scene.locate(scene,L,conf.px,mode==='pin'?24:+$('maxFields').value,anchors,mode==='manual',report)
 }finally{for(const s of scene){delete s.planes;delete s.land}}
 const sources=next.frames.map(({rects,score},index)=>({
  name:'R'+pad(index+1),mosaic:true,match:score,
  files:rects.map((rect,i)=>{
   const src=scene[i],virtual={name:src.file.name,src,rect};
   meta.set(virtual,{...known(src.file),width:rect.w,height:rect.h,originalWidth:src.w,originalHeight:src.h,left:rect.x,top:rect.y});
   return virtual
  })
 }));
 return {next,sources}
}
// Coordinates in different windows live in a single original-file pixel system.
function excludeOverlaps(fields){
 if(!fields[0]?.mosaic)return;
 const seen=[],key=(g,r)=>r.boxes.map((q,i)=>{
  if(!eligible(q))return null;const o=g.files[i].rect;
  return [(q.p.x+.5)*g.frames[i].s+o.x,(q.p.y+.5)*g.frames[i].s+o.y,q.p.r*g.frames[i].s]
 });
 // A removed frame no longer has a crop. Read its original tracker point
 // so that another window cannot silently reinstate the very same target.
 const vetoes=[];
 for(const g of fields)for(const r of [...g.full,...g.weak]){
  const days=r.tr.points.flatMap((p,i)=>p?.status==='skip'||p?.measure?.method==='人工排除'?[i]:[]);
  if(!days.length)continue;
  const pts=r.tr.points.map((p,i)=>{
   if(!p||p.status==='review')return null;
   const s=g.frames[i].s,o=g.files[i].rect;
   return [(p.x+.5)*s+o.x,(p.y+.5)*s+o.y,p.r*s]
  });
  r.manualExclusion='人工排除帧 '+days.map(i=>'D'+(i+1)).join('、');
  if(!r.complete&&!r.why?.includes('人工排除'))r.why=[r.manualExclusion,r.why].filter(Boolean).join(' · ');
  vetoes.push({g,r,days,pts})
 }
 function sameExcludedTrack(a,g,pts){
  if(a.g===g)return false;
  const close=i=>{
   const p=pts[i],q=a.pts[i];
   return p&&q&&Math.hypot(p[0]-q[0],p[1]-q[1])<.55*Math.min(p[2],q[2])
  };
  // Require the excluded frame itself and repeated agreement across days.
  // One crowded frame or two neighbouring tracks are insufficient.
  return a.days.some(close)&&pts.filter((p,i)=>close(i)).length>=5
 }
 const rows=fields.flatMap(g=>g.full.map(r=>({g,r}))).sort((a,b)=>Tracker.byFocus(a.r,b.r));
 for(const {g,r} of rows){
  if(r.manualExclusion)continue; // checkGrowth retains explicit diameter exclusions.
  const pts=key(g,r),veto=vetoes.find(a=>sameExcludedTrack(a,g,pts));
  if(veto||seen.some(a=>a.g!==g&&pts.some((p,i)=>Math.hypot(p[0]-a.pts[i][0],p[1]-a.pts[i][1])<.52*(p[2]+a.pts[i][2])))){
   r.why=veto?'与 '+veto.g.name+' / '+veto.r.tr.uid+' 的人工排除轨迹重合':'与其他视野的入选轨迹重合';
   r.complete=false;r.tr.checked=false;r.duplicate=true;
   g.full.splice(g.full.indexOf(r),1);g.weak.push(r)
  }else seen.push({pts,g})
 }
 for(const g of fields)for(const r of g.weak){
  if(!r.n||r.duplicate||r.manualExclusion)continue;
  const pts=key(g,r);
  if(seen.some(a=>a.g!==g&&pts.filter((p,i)=>p&&a.pts[i]&&Math.hypot(p[0]-a.pts[i][0],p[1]-a.pts[i][1])<.52*(p[2]+a.pts[i][2])).length>=Math.ceil(.5*r.n))){
   r.duplicate=true;r.tr.checked=false;r.why='与其他视野的入选轨迹重合'
  }
 }
 for(const g of fields)for(const list of [g.full,g.weak])list.forEach((r,i)=>r.pos=i+1)
}

function recognition(g,q,i,m) {
 const W=g.px,rr=q.p.r*g.frames[i].s;
 let R=rr*1.2;
 if(diameter(g,m))R=Math.max(...m.poly.map(([x,y])=>Math.max(Math.abs(x-q.x),Math.abs(y-q.y))))+Math.max(.008*W,2);
 R=Math.min(.46*W,Math.max(R,.026*W));
 const x=q.x-q.left,y=q.y-q.top,v=R*.47;
 return {x,y,R,v,path:[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>'M'+(x+a*R)+' '+(y+b*(R-v))+'v'+b*v+'h'+(-a*v)).join('')}
}
function drawBox(k,g,q,i,m,factor=1){
 const box=recognition(g,q,i,m);
 k.save();k.scale(factor,factor);k.lineWidth=Math.max(1.15/factor,g.px*.0028);
 k.strokeStyle=diameter(g,m)?'#00ecd3':'#ffd451';k.shadowBlur=1.8;k.shadowColor='#123841';
 k.stroke(new Path2D(box.path));k.restore()
}
function originalXY(file,q){
 const {x,y}=file.rect||{x:0,y:0};
 return q?{x:q.x+x,y:q.y+y,left:q.left+x,top:q.top+y}:null
}
// A TIFF cutout is reconstructed directly from decoded integer samples, never from canvas.
async function rawTiff(z,dest,i,file,g,q){
 if(!tiffName(file))return '源为非 TIFF，提供解码 PNG';
 const a=originalXY(file,q);
 if(q.outside)return '透明补边，未输出原位深 TIFF';
 let source=file.src;
 try{
  if(!source){
   source=await openTileTiff(file.slice?file:new Blob([await file.arrayBuffer()]))
  }
  if(source.originalReason)return source.originalReason;
  const data=await source.original(a.left,a.top,g.px,g.px,g.um);
  await z.add(dest+'/原位深TIFF/Day'+(i+1)+'.ome.tif',data);
  return source.depth+' bit TIFF'
 }catch(e){
  if(/ZIP32|已取消/.test(e.message))throw e;
  return '未输出原位深 TIFF · '+e.message
 }finally{if(!file.src)source?.close()}
}
async function embedPNG(blob){
 const b=new Uint8Array(await blob.arrayBuffer());let out='';
 for(let p=0;p<b.length;p+=24576)out+=btoa(String.fromCharCode(...b.subarray(p,p+24576)));
 return out
}
// Audit contact sheets are separate from the formal publication exports.
// Native source tiles + vector overlays. No guessing for days with no match.
async function reviewBook(){
 assertCurrent(groups);
 if(pendingGrowth())throw Error('请完成测量后再导出复核册。');
 const entries=groups.map(g=>auditRows(g).sort(Tracker.byFocus));
 const total=entries.reduce((n,list)=>n+list.length,0);
 if(!total)throw Error('暂无可逐帧核查的记录。可先查看视野与时间 CSV。');
 const start=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>微序 3.8 · 原图复核册</title>
<style>*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0 auto;max-width:1450px;padding:20px 3% 55px;font:15px/1.65 system-ui,"Microsoft YaHei",sans-serif;letter-spacing:.05px;color:#123936;font-variant-numeric:tabular-nums}a{color:#07685d;text-decoration:none}h1{font-size:29px;margin:7px 0}h2{font-size:21px;margin:5px 0}p{margin:4px 0 8px}header{border-top:5px solid #066d61;padding:16px 0}.guide{font-size:14px;color:#465f5c}section{margin-top:23px;scroll-margin-top:12px}article{margin:15px 0 24px;padding-top:12px;border-top:1px solid #c7d9d5;break-inside:avoid}strong{font-size:17px}aside{background:#edf6f3;padding:10px 13px;margin:12px 0}.grid{display:grid;grid-template-columns:repeat(7,minmax(115px,1fr));gap:6px;overflow:auto;text-align:center}.im{display:grid;position:relative;aspect-ratio:1;align-items:center;justify-content:center;background:#eff3f2;color:#778885}.im img,.im svg{position:absolute;left:0;top:0;width:100%;height:100%}.im svg{display:none;pointer-events:none}#outline:checked~main .mask,#rim:checked~main .rim{display:block}label{margin-right:20px;cursor:pointer}small{font-size:12.5px;color:#526e6c;display:block}b{font-size:15px}.issue{color:#954410}.ref{font-size:13px;color:#586966}table{border-collapse:collapse;width:100%;margin:10px 0 18px}th,td{text-align:right;padding:5px 10px;border-bottom:1px solid #dce6e3}th:first-child,td:first-child{text-align:left}th{font-weight:600;background:#edf6f3}nav{border:1px solid #dce6e3;padding:10px 16px}h2 a{float:right;font-size:14px;font-weight:400}input{accent-color:#08756b}code{font-size:12px}@media print{body{padding:0;font-size:12px}.grid{grid-template-columns:repeat(7,1fr);gap:3px}small,b{font-size:10px}a{color:inherit}section{break-before:page}}</style>
<body id="top"><header><b>微序 3.8　/　原图复核册</b><h1>逐视野检查定位与测量</h1>`;
 const headers=[],parts=[],checkRims=[],singleDrops=[];
 const num=x=>Number.isFinite(x)?x.toFixed(1):'—';
 let bytes=0;
 for(const [gi,g] of groups.entries()){
  const list=entries[gi],times=timingNotice([g]),ng=gi+1;
  const valid=list.filter(r=>r.qc.diam.every(d=>d>0)).length;
  const name=pad(ng)+'　'+esc(g.name);
  headers.push('<tr><td><a href="#f'+ng+'">'+name+'</a></td><td>'+g.graph.main.length+' / 7</td><td>'+g.candidates.length+'</td><td>'+g.extras.length+'</td><td>'+valid+'</td><td>'+g.full.length+'</td></tr>');
  const starts=g.graph.main.map(n=>'D'+(n+1)).join('、');
  const title='<section id="f'+ng+'"><h2><a href="#top">返回目录 ↑</a>'+name+'</h2><p>可配准时点　'+starts+'　·　标定 '+Number(g.um.toFixed(6))+' µm/像素</p>'+(times?'<small>'+esc(times)+'</small>':'');
  parts.push(title);
  if(!list.length){parts.push('<aside>没有符合复核条件的轨迹。请检查原图的视野重叠与对焦。</aside></section>');continue}
  const widths=list.map(r=>{
   let size=132;
   for(const [i,q] of r.boxes.entries())if(measureAt(r,q)){
    size=Math.max(size,Math.min(256,3.3*q.p.r*g.frames[i].s));
    for(const [x,y] of readAt(r,q)?.poly||[])size=Math.max(size,10+2*Math.max(Math.abs(x-q.x),Math.abs(y-q.y)));
    const z=q.p.rim;
    if(z)size=Math.max(size,10+2*(z.r+Math.max(Math.abs(z.x-q.x),Math.abs(z.y-q.y))));
   }
   return Math.min(Math.ceil(size),...g.frames.map(f=>Math.min(f.w0,f.h0)))
  });
  const tiles=list.map(()=>[]);
  for(let i=0;i<7;i++){
   progress('制作原图复核册',g.name+' · '+(i+1)+' / 7',(gi+i/7)/groups.length);
   const f=g.files[i],src=await load(f);
   for(const [j,r] of list.entries()){
    if(cancelled)throw Error('已取消');
    const q=r.boxes[i],a=r.qc,d=a.diam[i],m=readAt(r,q);
    const matches=measureAt(r,q),w=widths[j],p=a.diam[i-1];
    let h='<div><strong>D'+(i+1)+'</strong><small>'+esc((known(f).date||'').replace('T',' ').slice(5,16))+'</small><div class="im">';
    if(matches){
     const left=clamp(rnd(q.x-w/2),0,src.width-w),top=clamp(rnd(q.y-w/2),0,src.height-w);
     const tile=mkCanvas(src,{left,top},w),encoded=await embedPNG(await png(tile));tile.width=1;
     bytes+=encoded.length;
     if(bytes>190*1024*1024)throw Error('复核册超过 190 MB，请按较少视野分批处理。');
     const xy=originalXY(f,{...q,left,top});
     h+='<img alt="D'+(i+1)+' 局部原图" loading="lazy" data-left="'+xy.left+'" data-top="'+xy.top+'" data-size="'+w+'" src="data:image/png;base64,'+encoded+'">';
     const layer=(kind,body)=>'<svg class="'+kind+'" viewBox="0 0 '+w+' '+w+'" fill="none" stroke-width="'+(w/120)+'">'+body+'</svg>';
     if(d)h+=layer('mask','<polygon stroke="#00edce" points="'+m.poly.map(([x,y])=>(x-left)+','+(y-top)).join(' ')+'"/>');
     const z=q.p.rim;
     if(z)h+=layer('rim','<circle stroke="#ffc148" stroke-dasharray="3 2" cx="'+(z.x-left)+'" cy="'+(z.y-top)+'" r="'+z.r+'"/>');
    }else h+='位置未确认';
    const ratio=d&&a.diam[0]?num(100*d/a.diam[0])+'%':'—';
    const rim=matches&&q.p.rim;
    const warn=a.low.includes('D'+(i+1));
    h+='</div><b title="'+esc(m?.method||'缺测')+'" class="'+(!d||p&&d<=p?'issue':'')+'">'+(d?num(d)+' µm':'缺测')+'</b><small>相对 D1　'+ratio+'</small><div class="ref">参考外缘 '+(rim?num(2*rim.r*g.um):'—')+'</div><small'+(warn?' class="issue"':'')+'>清晰 '+marks(a.focus[i])+(warn?' 低':'')+'</small>';
    h+='<small title="'+esc(inputCaption(f))+'">'+(matches?'X '+Math.round(originalXY(f,q).x)+' · Y '+Math.round(originalXY(f,q).y):'未计入')+'</small>';
    const hint=[m?.method==='手描轮廓'?'人工描边':'',measurementWarning(g,r,i,m)].filter(Boolean).join(' · ');
    if(hint)h+='<small class="issue">'+esc(hint)+'</small>';
    tiles[j].push(h+'</div>')
   }
  }
  for(const [j,r] of list.entries()){
   const v=r.qc,who=r.tr.uid;
   const label=r.auditOnly?'仅复核':v.pass?'通过核查':'未入选';
   const pos=r.boxes.map(q=>q?.p.rim?.r);
   const allRim=r.boxes.every((q,i)=>measureAt(r,q)&&pos[i]>0);
   const note=allRim&&pos.every((x,i)=>!i||x>pos[i-1])&&!v.pass?'　参考外缘值逐次上升。正式筛选按主测直径及定位、对焦结果判定。':'';
   const anchor='<a href="#f'+ng+'-'+who+'">'+name+' / '+who+'</a>';
   if(note)checkRims.push(anchor);
   if(v.down.length===1&&!v.flat.length&&v.diam.every(x=>x>0))singleDrops.push(anchor);
   parts.push('<article id="f'+ng+'-'+who+'"><strong>'+who+'　'+label+'</strong>　清晰 '+marks(r.score)+'　·　相似 '+marks(r.tr.similarity)+'　·　局部边长 '+num(widths[j]*g.um)+' µm<p class="issue">'+esc(v.reason||'七次测量与清晰度通过')+esc(note)+'</p><div class="grid">'+tiles[j].join('')+'</div></article>')
  }
  parts.push('</section>')
 }
 const measured=entries.flat().filter(r=>r.qc.diam.every(d=>d>0));
 const glance='<p>有七次直径读数的记录共 '+measured.length+' 条，其中末次高于首次 '+measured.filter(r=>r.qc.diam[6]>r.qc.diam[0]).length+' 条。统计含仅供复核的记录，不能代表全组生长。</p>'+
 (singleDrops.length?'<p>五次上升、一次下降，未通过递增筛选　'+singleDrops.join('　·　')+'</p>':'')+
 (checkRims.length?'<p>参考外缘逐次上升但未入选，建议比对两种轮廓　'+checkRims.join('　·　')+'</p>':'');
 const info='<p>'+groups.length+' 个视野　·　'+total+' 条核查记录　·　'+groups.reduce((a,g)=>a+g.full.length,0)+' 条通过正式筛选</p></header><aside>本册包含未通过筛选的轨迹，仅供回查。正式入选图请在软件中另行导出。空位没有补图或推算。</aside><p class="guide">各视野内按清晰度排序。综合清晰度只计算已确认位置。直径显示一位小数，升降比较使用未舍入值。局部图取自解码后的原始像素，行内边长一致，页面显示会缩放。靠边时移动局部窗口以保留实拍内容。16 位源图在本册以 8 位显示。D1–D7 为输入次序。点视野名称可跳转。</p>';
 const lead='<table><tr><th>视野</th><th>配准</th><th>完整候选</th><th>仅复核</th><th>七次有读数</th><th>通过</th></tr>'+headers.join('')+'</table><p class="guide">粗体显示主测直径。'+exportMethodNote()+'棕色代表缺测、持平或下降。下方参考外缘值（µm）和橙色虚线来自 192 条射线的拟合，仅供核查，不参与筛选，也不填补缺测。X、Y 是原图像素位置。请核查轮廓提醒，尤其是邻球贴连、边界不清和小于一个像素的变化。</p><input id="outline" type="checkbox"><label for="outline">青色 · 显示测量轮廓</label><input id="rim" type="checkbox"><label for="rim">橙色虚线 · 显示参考外缘</label><main>';
 download(new Blob([start,info,glance,lead,...parts,'</main></body></html>'],{type:'text/html;charset=utf-8'}),'微序3.8_原图复核册.html')
}
$('reviewBook').onclick=()=>task('制作原图复核册',reviewBook);

async function separateFigures(){
 verifySelection(groups);
 const fmt=$('figureFormat').value;
 if(!['dualpng','dualsvg','raw','frame','tif'].includes(fmt))throw Error('请选择支持的导出格式。');
 const rows=groups.flatMap(g=>selected(g).map(r=>({g,r}))).sort((a,b)=>a.r.overall-b.r.overall);
 if(!rows.length)throw Error('请先选中合格目标。');
 const dual=fmt==='dualpng'||fmt==='dualsvg',direct=dual&&rows.length===1;
 const z=direct?null:new LocalZip(),manifest=[['视野','目标','时间点','照片','原图左_px','原图上_px','边长_px','µm/px',usingOuter()?'直径_µm':'等效直径_µm','Day1相对值_%','备注','测量方法',...fitColumns()]];
 let out,done=0;
 for(const {g,r} of rows){
  const prefix=pad(groups.indexOf(g)+1)+'_'+safe(g.name)+'_'+r.tr.uid;
  const W=g.px,parts=[],montage=fmt==='dualpng'?contact(g,r):null;
  const base=diameter(g,readAt(r,r.boxes[0]));
  for(let i=0;i<7;i++){
   const q=r.boxes[i],file=g.files[i],m=getM(q),d=diameter(g,m);
   progress('导出所选图片',prefix+' · Day '+(i+1),done++/(rows.length*7));await delay(1);
   const a=originalXY(file,q);
   manifest.push([g.name,r.tr.uid,i+1,file.name,a.left,a.top,W,g.um,d,d&&base?100*d/base:null,frameNote(g,r,i),m?.method,...fitValues(m,file)]);
   if(fmt==='tif'){
    const s=await rawTiff(z,prefix,i,file,g,q);
    if(!/^\d+ bit TIFF$/.test(s))throw Error(file.name+' · '+s+'。可选无标注 PNG 或批量导出 ZIP。');
    continue
   }
   const c=mkCanvas(await load(file),q,W),name=prefix+'/Day'+(i+1)+'.png';
   if(montage)fillContact(montage,g,r,i,c,q,m);
   else if(fmt==='dualsvg')parts[i]=await embedPNG(await png(c));
   else{
    if(fmt==='frame'){scale(c,g);drawBox(ctx(c),g,q,i,m)}
    await z.add(name,await png(c))
   }
   c.width=1
  }
  if(dual){
   const data=montage?await png(montage):contactVector(g,r,parts);
   if(montage)montage.width=1;
   const name=prefix+'_七日对照.'+fmt.slice(4);
   if(direct)out={data,name};else await z.add(name,data)
  }
 }
 if(direct)download(out.data,out.name);
 else{
  await z.add('图片记录.csv',csv(manifest));
  download(z.finish(),'微序3.8_'+fmt+'_'+rows.length+'个目标.zip');

 }
}

function toast(s){txt('toast',s);show('toast');clearTimeout(toastId);toastId=setTimeout(()=>show('toast',false),4900)}
function notice(s){txt('note',s);show('note',!!s)}
function progress(title,msg,v){txt('busyTitle',title);txt('progressMsg',msg);$('bar').style.width=clamp(v*100,0,100)+'%';if(cancelled)throw Error('已取消')}
async function task(label,fn){
 if(working)return;
 working=true;cancelled=false;$('workspace').inert=true;$('editor').inert=true;progress(label,'准备中…',.01);show('status');
 try{await delay(24);await fn()}catch(e){console.error(e);if(!cancelled)notice(e.message||String(e));if(groups.length&&!edit){try{draw(true)}catch{}}toast(e.message||String(e))}
 finally{working=false;$('workspace').inert=!!edit;$('editor').inert=false;show('status',false)}
}
$('cancel').onclick=()=>{cancelled=true;txt('progressMsg','正在取消…')};
const current=()=>groups[gi];
function optNum(id){const e=$(id);if(!e.value||!e.checkValidity())throw Error(id==='side'?'边长需为 1000 至 2000 µm 的整数。':'每个视野取 1 至 100 个候选。');return Number(e.value)}
function validate(){optNum('amount');optNum('side');if($('fallback').validity?.badInput||$('fallback').value&&(!$('fallback').checkValidity()||!Number.isFinite(+$('fallback').value)||!(+$('fallback').value>0)))throw Error('请填写有效的像素尺寸。')}
function known(file){return meta.get(file)||{}}
async function load(file){
 if(cache.has(file))return cache.get(file);
 let c;
 if(file.src){
  const {x,y,w,h}=file.rect;c=await file.src.read(x,y,w,h)
 }else{
  let r;
  if(file.inPptx){
   const data=new Blob([await file.arrayBuffer()]);
   r=tiffName(file)?await openTileTiff(data):await photoSource(data)
  }else r=await mosaicSource(file);
  try{
   if(r.w*r.h>50000000||Math.max(r.w,r.h)>16384)throw Error('单张图过大，请在“拼接大图”中导入原始图片。');
   c=tiffName(file)?await r.read(0,0,r.w,r.h):await r.read();
   meta.set(file,{width:c.width,height:c.height,date:r.date,dateSource:r.dateSource||"",warning:r.warning,um:r.um,umX:r.umX,umY:r.umY})
  }finally{r.close()}
 }
 cache.set(file,c);
 while(cache.size>1&&Array.from(cache.values()).reduce((a,b)=>a+b.width*b.height,0)>13500000)cache.delete(cache.keys().next().value);
 return c
}
function reduced(src,w){
 const scale=Math.min(w/src.width,1024/src.height),c=cv(Math.max(1,rnd(src.width*scale)),Math.max(1,rnd(src.height*scale)));const g=ctx(c);g.imageSmoothingQuality='high';g.drawImage(src,0,0,c.width,c.height);return c
}
const compareName=(a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true,sensitivity:'base'});
const isPhoto=f=>/\.(tiff?|btf|tf8|bigtiff|jpe?g|bmp|webp|png)$/i.test(f.name);
function askReset(){return !groups.length||confirm('重新导入或重新分析将清除当前结果、人工修订和本批操作日志。需要留档请先取消并导出。继续吗？')}
function reset(){
 resetMap();
 staged=[];groups=[];gi=0;review=false;all=false;cache.clear();notice('');show('staging');$('fallback').value='';stage()
}
let previewQueue=Promise.resolve(),inputRevision=0;
function stage(){
 const revision=++inputRevision;
 if(!groups.length){
  tileRevision++;runToken++;
  for(const id of ['qcRows','head','rows','tabs'])$(id).replaceChildren();
  $('qcRows').onclick=null;$('reviewNow').onclick=null;$('ledger').lastScope=null;$('ledger').open=false;
  $('zoneFilter').replaceChildren()
 }
 let previewFailed=false;
 const ready=staged.length>0&&staged.every(g=>completeInput(g.files)),done=groups.length>0,batch=staged.length>1||staged[0]?.files.length>7;
 const src=staged[0],files=src?src.files:[];
 show('modify',done);show('example',!staged.length);show('clear',staged.length);show('drop',!staged.length);
 show('slots',!batch);show('stagedbar',!done&&!batch&&!!files.length);show('batchStage',batch);
 show('results',done);show('apply',done);$('run').disabled=!ready;
 $('stage').classList.toggle('compact',done&&$('staging').hidden);
 txt('stageTitle',done?'已分析 '+groups.length+' 个视野 · '+groups.length*7+' 张照片':batch?'已导入 '+staged.length+' 个视野':staged.length?'核对拍摄顺序　'+files.length+' / 7':'导入同一视野的 7 张照片');
 txt('intro',batch?'以下每行作为一个视野，文件从左向右对应 Day 1 到 Day 7。':'按 Day 1 到 Day 7 逐张添加，或一次多选 7 张。每个视野独立追踪。');
 txt('modify',$('staging').hidden?'查看输入':'收起输入');txt('runText',done?'重新分析':batch?'分析全部视野':'分析 7 天');
 $('slots').innerHTML='';$('batchStage').innerHTML='';
 if(batch){
  staged.forEach((g,i)=>{
   const row=document.createElement('div');row.className='spread';const t=document.createElement('div');t.className='grow truncate';
   t.innerHTML='<b>'+esc(g.name)+'</b>　<small>'+esc(g.files.map(inputCaption).join('　›　'))+'</small>';t.title=g.files.map(inputCaption).join(' → ');row.append(t);
   const badge=document.createElement('span');badge.className='tag'+(g.files.length===7?'':' warn');badge.textContent=g.files.length+' / 7';row.append(badge);
   if(!done)row.append(button('移除',()=>{staged.splice(i,1);if(staged.length)stage();else reset()},'txt sm'));
   $('batchStage').append(row)
  })
 }else for(let i=0;i<7;i++){
  const f=files[i],d=document.createElement('div');d.className='slot '+(f?'full':'empty');
  const h=document.createElement('div');h.className='spread tight';h.innerHTML='<strong>Day '+(i+1)+'</strong>';
  const act=document.createElement('div');act.className='flex tight';
  function swap(j){if(large)resetMap();[files[i],files[j]]=[files[j],files[i]];stage()}
  if(f&&!done){
   if(i>0)act.append(button('‹',()=>swap(i-1),'order'));
   if(i+1<files.length)act.append(button('›',()=>swap(i+1),'order'));
   act.append(button('×',()=>{if(large)resetMap();files.splice(i,1);if(files.length)stage();else reset()},'order'))
  }
  h.append(act);d.append(h);
  const pick=button(f?'…':'＋',()=>choose(f?i:-1),'pick');pick.disabled=done;pick.title=f?f.name:'添加下一张照片';
  d.append(pick);$('slots').append(d);
  if(f){
   const lbl=document.createElement('div');lbl.className='truncate';lbl.textContent=[f.pptHeading,f.name].filter(Boolean).join(' · ');lbl.title=lbl.textContent;d.append(lbl);
   previewQueue=previewQueue.then(async()=>{try{
    if(revision!==inputRevision||!pick.isConnected)return;
    if(large){
     const data=await mosaicSource(f);if(revision!==inputRevision||!pick.isConnected)return;
     pick.textContent=data.w+' × '+data.h;pick.style.fontSize='13px';
     if(data.small){pick.textContent='';pick.append(reduced(data.small,270))}
    }else{
     const c=await load(f);if(revision!==inputRevision||!pick.isConnected)return;pick.textContent='';pick.append(reduced(c,270))
    }
    const info=known(f);if(info.date){const tm=document.createElement('div');tm.className='mono muted';tm.style.fontSize='11px';tm.textContent=info.date.slice(5,16).replace('T',' ');d.append(tm)}
    if(!info.um&&!done&&pick.isConnected&&!previewFailed&&!+$('fallback').value){show('note');txt('note','有照片缺少 OME 标定。请在下方设置 µm/像素，才能按物理尺寸裁图。');$('advanced').open=true}
   }catch(e){
    if(revision!==inputRevision||!pick.isConnected)return;
    pick.textContent='读取失败';pick.style.fontSize='12px';pick.title=e.message;
    if(!done){previewFailed=true;$('run').disabled=true;notice('Day '+(i+1)+' · '+f.name+'　'+e.message+' 请点击替换。')}
   }})
  }
 }
 if(batch&&!ready)notice('每个子文件夹或 PPT 视野须恰好有 7 张照片。请移除不完整的组或重新导入。')
 else if(!done)notice('');syncMode();
 const hint=ready&&!done?sequenceSummary(staged):'';
 const timing=!hint&&ready&&!done?timingNotice(staged):'';
 txt('sequenceNote',hint?'请核对输入顺序。'+hint+'　确认后才会按当前次序分析。':timing);show('sequenceNote',!!(hint||timing))
}
function choose(i=-1){replaceIndex=i;$('files').multiple=i===-1;$('files').accept='.tif,.tiff,.btf,.tf8,.bigtiff,.jpg,.jpeg,.png,.bmp,.webp'+(i<0&&!large?',.pptx':'');$('files').click()}
async function ingest(input,dir=false,idx=-1){
 const list=[...input].filter(f=>!f.name.startsWith('.'));
 const files=list.filter(f=>isPhoto(f)||!dir&&/\.pptx$/i.test(f.name));
 if(!dir&&list.length!==files.length)return toast('未导入。包含不支持的文件 '+list.find(f=>!files.includes(f)).name+'，请只选图片或单独选择 PPTX。');
 if(idx>=0&&(files.length!==1||!staged[0]?.files[idx]))return toast('请仅选择一张照片替换原有日期。');
 if(!files.length)return toast('请导入 TIFF、PNG、JPG、BMP、WebP 或 PPTX。');
 if(!askReset())return;
 await task('读取照片',async()=>{
  const ppt=files.filter(f=>/\.pptx$/i.test(f.name));let next;
  if(large&&(ppt.length||dir))throw Error('拼接模式每次读取同一孔的 7 张源图。PPTX 和普通文件夹请在常规模式打开。');
  if(ppt.length){
   if(files.length!==1||idx!==-1)throw Error('请单独选择一份 PPTX。');
   next=await readPptx(ppt[0]);
  }else if(dir){
   const map=new Map();
   for(const f of files){const k=f.webkitRelativePath.split('/').slice(0,-1).join('/');if(!map.has(k))map.set(k,[]);map.get(k).push(f)}
   next=Array.from(map,([name,arr])=>({name,files:arr.sort(compareName)})).sort(compareName)
  }else{
   const previous=!groups.length&&staged.length===1?staged[0]:null;
   const a=previous?previous.files.slice():[];
   if(idx>=0)a[idx]=files[0];else a.push(...files.sort(compareName));
   const dup=a.findIndex((f,i)=>a.indexOf(f)!==i);
   if(dup>=0)return toast('Day '+(a.indexOf(a[dup])+1)+' 和 Day '+(dup+1)+' 重复选择了同一文件，请重新选择。');
   if(a.length>7)throw Error('单个视野需要 7 张照片。多个视野请分子文件夹后批量导入。');
   next=[{name:previous?.name||'视野 01',files:a}]
  }
  if(!next.length)throw Error('没有找到可处理的视野。');
  if(next.length>40)throw Error('请按每批最多 40 个视野分批处理。');
  let nextLarge=large;
  if(ppt.length){
   const pics=next.flatMap(g=>g.files);
   for(let i=0;i<pics.length;i++){
    const f=pics[i];progress('核对 PPTX 照片',f.name,(i+1)/pics.length);
    try{
     const blob=new Blob([await f.arrayBuffer()]);
     const a=tiffName(f)?await openTileTiff(blob):await photoSource(blob);
     a.close();
     if(a.w*a.h>50000000||Math.max(a.w,a.h)>16384)throw Error('照片过大，请用拼接大图模式导入原图。');
     meta.set(f,{width:a.w,height:a.h,date:a.date||'',dateSource:a.dateSource||'',warning:a.warning,um:a.um,umX:a.umX,umY:a.umY})
    }catch(e){throw Error(f.name+'　'+e.message)}
   }
  }else{
   // Commit the new mode only after every header passes. Failed imports leave
   // the current sequence and any edits available to the user.
   for(let i=0;i<files.length;i++){
    const f=files[i];progress('核对图片头',f.name,(i+1)/files.length);
    const a=await mosaicSource(f);
    a.close();
    if(dir&&(a.w*a.h>50000000||Math.max(a.w,a.h)>16384))throw Error(f.name+'　图片过大，请按单组在“拼接大图”导入。');
    if(!dir&&(a.w*a.h>18000000||Math.max(a.w,a.h)>16000||f.size>220*1024*1024))nextLarge=true
   }
   if(cancelled)throw Error('已取消');
   if(nextLarge&&next.some(g=>g.files.some(f=>f.inPptx)))throw Error('拼接大图不能混用 PPTX 内嵌照片，请重新导入 7 张源图。');
  }
  if(groups.length){
   const checked=[];
   for(const g of next){
     if(g.files.length>7)continue;
     const frames=[];
     for(const f of g.files){
      progress('核对替换照片',g.name+'　'+f.name,(checked.length+frames.length/g.files.length)/next.length);
      if(nextLarge){
       const src=await mosaicSource(f);
       try{
        const thumb=await src.thumb(24);
        frames.push({w0:src.w,h0:src.h,g:ctx(thumb).getImageData(0,0,thumb.width,thumb.height).data})
       }finally{src.close()}
      }else{
       const c=await load(f),small=cv(24),k=ctx(small);k.imageSmoothingEnabled=false;k.drawImage(c,0,0,24,24);
       frames.push({w0:c.width,h0:c.height,g:k.getImageData(0,0,24,24).data})
      }
     }
     await checkRepeatedField(g,frames,checked);checked.push({frames,files:g.files,name:g.name})
   }
   if(cancelled||!confirmOrder(next.filter(g=>completeInput(g.files))))return
  }
  // Calibration follows this sequence only. Keep it while adding or replacing a day.
  if(cancelled)throw Error('已取消');
  if(staged.length&&(groups.length||dir||ppt.length||staged.length>1))$('fallback').value='';
  large=nextLarge;if(large)resetMap();
  tileRevision++;cache.clear();groups=[];staged=next;gi=0;show('staging');stage()
 })
}
$('select').onclick=$('more').onclick=()=>choose();$('folderBtn').onclick=()=>$('folderInput').click();
$('files').onchange=e=>{const arr=[...e.target.files];e.target.value='';ingest(arr,false,replaceIndex);replaceIndex=-1};
$('folderInput').onchange=e=>{const arr=[...e.target.files];e.target.value='';ingest(arr,true)};
$('clear').onclick=()=>{if(askReset()){tileRevision++;reset()}};
$('modify').onclick=()=>{show('staging',$('staging').hidden);stage()};
$('sortNames').onclick=()=>{if(large)resetMap();staged[0].files.sort(compareName);stage()};
const zoned=d=>/(?:Z|[+-]\d{2}:?\d{2})$/.test(d);
const shotClock=s=>Date.parse(zoned(s)||!s.includes('T')?s:s+'Z');
$('sortDates').onclick=async()=>{
 const a=staged[0].files;
 await previewQueue;
 if(a!==staged[0]?.files||working||groups.length)return;
 if(!a.every(f=>known(f).date&&Number.isFinite(shotClock(known(f).date))))return toast('部分照片没有拍摄时间，请用左右箭头调整。');
 if(a.some(f=>zoned(known(f).date)!==zoned(known(a[0]).date)))return toast('采集时间的时区标注不一致，请手动核对顺序。');
 if(a.some(f=>known(f).date.includes('T')!==known(a[0]).date.includes('T'))&&new Set(a.map(f=>known(f).date.slice(0,10))).size<a.length)return toast('部分照片只有日期，无法确认同日顺序，请手动核对。');
 if(large)resetMap();a.sort((a,b)=>shotClock(known(a).date)-shotClock(known(b).date));stage()
};
window.ondragover=e=>{e.preventDefault();if(!working)document.body.classList.add('drag')};
window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')};
window.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');if(!working&&!edit&&$('help').hidden)ingest(e.dataTransfer.files)};
$('calc').onclick=()=>{
 const a=Number(prompt('原图标尺表示多少 µm？','500'));if(!(a>0))return;
 const b=Number(prompt('这条标尺在原图中横跨多少像素？'));if(!(b>0))return;
 const pitch=Number((a/b).toFixed(8));
 if(!Number.isFinite(pitch)||pitch<Number($('fallback').min))return toast('换算结果无效，请核实原图标尺的长度和像素数。');
 $('fallback').value=pitch;$('fallback').dispatchEvent(new Event('change'))
};
function config(g,fullScene=false){
 const info=g.files.map(known),manual=+$('fallback').value;
 if(info.some(q=>q.umY&&q.um&&Math.abs(q.umY/q.um-1)>.0005))throw Error('横纵像素间距不一致，请先提供方形像素的原图。');
 const ums=info.map(q=>q.um||manual);
 const um=info.find(q=>q.um)?.um||manual;
 if(!ums.every(v=>v>0&&isFinite(v))){$('advanced').open=true;throw Error('请在「标定、边界和导出设置」填写缺失的 µm/像素，或按原图标尺换算。')}
 if(ums.some((v,i)=>Math.abs(v/um-1)>.0005||[info[i].umX,info[i].umY].some(axis=>axis&&Math.abs(axis/v-1)>.0005)))throw Error('同一视野的像素尺寸不同，请使用同一倍率的原图。');
 if(g.mosaic&&g.um&&Math.abs(um/g.um-1)>.0005)throw Error('拼接图标定已改变，请重新分析大图。');
 if(!fullScene&&info.some(q=>q.width!==info[0].width||q.height!==info[0].height))throw Error('同一视野的分辨率不同，请使用未缩放的同尺寸原图。');
 const px=clamp(rnd(optNum('side')/um),Math.ceil(1000/um-1e-7),Math.floor(2000/um+1e-7));
 if(!Number.isFinite(px)||px<60||px>6000||((g.mosaic||fullScene)&&info.some(q=>px>Math.min(q.width,q.height)))||px>1.8*Math.min(info[0].width,info[0].height))throw Error('设定裁图超出可用范围。请核实边长、标定和原图视野。');
 return {um,px,cal:info.some(q=>!q.um)?'含手动标定':'OME 标定'}
}
function assertCurrent(gs){
 validate();
 for(const g of gs){
  const a=config(g);
  if(a.px!==g.px||a.um!==g.um||g.edgeMode&&g.edgeMode!==$('edge').value)throw Error('设置与当前分析不一致，请重新确认标定、边长与边界。')
 }
}
function protectDrawings(g,next){
 if(g.px===next.px)return;
 for(const tr of g.pool)for(const [i,point] of tr.points.entries()){
  const m=point?.measure;
  if(m?.method!=='手描轮廓')continue;
  const x=(point.x+.5)*g.frames[i].s,y=(point.y+.5)*g.frames[i].s;
  const clipped=(cx,cy)=>{
   const l=Math.round(cx-next.px/2),t=Math.round(cy-next.px/2);
   return m.poly.some(([u,v])=>u<=l||v<=t||u>=l+next.px-1||v>=t+next.px-1)
  };
  if(clipped(x,y)||m.anchor&&clipped(x+m.anchor.dx,y+m.anchor.dy)){
   const err=Error(g.name+' / '+tr.uid+' / D'+(i+1)+' 的手描轮廓会被新裁图截断。已保留原设置和手描结果，请换用更大的边长或先复核该帧。');
   err.protectDrawing=true;throw err
  }
 }
}
function rerank(g,resetChecks=true){
 const next=config(g);
 protectDrawings(g,next);
 if(g.um!==next.um)for(const tr of g.pool)for(const point of tr.points){
  const m=point?.measure;
  if(m&&m.method!=='手描轮廓'&&m.method!=='人工排除')delete point.measure
 }
 g.appliedSettings={side:$('side').value,fallback:$('fallback').value,edge:$('edge').value};
 g.edgeMode=$('edge').value;Object.assign(g,next);const padOn=!g.mosaic&&$('edge').value==='pad';
 let ranks=Tracker.rank(g.frames,g.pool,g.px,padOn);
 const existing=new Set(ranks.map(r=>r.tr));
 for(let tr of g.pool)if(!existing.has(tr))ranks.push({tr,score:tr.sharpness,clean:tr.clean,zone:tr.zone,consistency:tr.consistency,why:tr.reason,boxes:Tracker.region(g.frames,tr,g.px,padOn)});
 g.full=[];g.weak=[];
 for(const r of ranks){
  r.boxes.forEach((q,i)=>centerCrop(g,r,i));
  const t=r.tr;
  const skipped=t.points.flatMap((p,i)=>p?.status==='skip'?['D'+(i+1)]:[]);
  if(skipped.length)r.why=['人工排除帧 '+skipped.join('、'),r.why].filter(Boolean).join(' · ');
  r.n=r.boxes.filter(q=>q&&!q.bad&&q.p.status!=='review').length;
  r.complete=r.n===7&&!r.why;
  if(r.why==='同一时间点与另一轨迹重合'){r.duplicate=true;t.checked=false}
  const k=r.complete?g.full:g.weak;
  r.pos=k.length+1;k.push(r);
  if(resetChecks||t.checked==null)t.checked=false;
  if(!r.complete)t.checked=false
 }
}
// An explicit longitudinal inclusion criterion. Never alter diameter or reassign identity to make a track fit.

function onSource(q){return !!q&&q.p.status!=='review'&&q.p.status!=='skip'}
function measureAt(r,q){
 // Preserve past interventions without queuing inference on rejected locations.
 if(r.historyOnly)return !!(onSource(q)&&q.p.measure&&!r.duplicate&&!(q.bad&&r.historyMosaic));
 return r.auditOnly?onSource(q):eligible(q)
}
function readAt(r,q){return measureAt(r,q)?q.p.measure:null}
function auditRows(g){return [...(g.candidates||[]),...(g.extras||[])]}
function assessExtra(g,r){
 const t=r.tr;
 delete r.historyOnly;delete r.historyMosaic;
 const edited=!!(t.reviewed||t.custom||r.manualExclusion||t.points?.some(p=>p&&(p.confirmed||p.status==='skip'||p.status==='manual'||p.measure?.method==='人工排除'||p.measure?.method==='手描轮廓')));
 // Keep these entries in the review ledger even after quality/overlap filters.
 // Read saved observations only. Never turn them into candidates, fill gaps,
 // re-fit excluded points or infer outside a mosaic window.
 function keepEdits(){
  if(!edited)return false;
  r.holdReason=r.why||t.reason||r.manualExclusion||'';
  r.historyOnly=true;r.historyMosaic=!!g.mosaic;
  r.auditOnly=[r.holdReason,'人工记录（仅保留已有测量）'].filter(Boolean).join(' · ');
  r.why=r.auditOnly;r.complete=false;t.checked=false;return true
 }
 if(r.duplicate||t.custom||!t.points||t.count<5||t.match<.48||t.similarity<.56||t.found<3||!g.graph||g.mosaic)return keepEdits();
 if(t.sharpness<.23&&t.reason)return keepEdits();
 if(r.boxes.filter(onSource).length<5)return keepEdits();
 if(r.boxes.some((q,i)=>onSource(q)&&g.candidates.some(old=>{
  const z=old.boxes[i];return z&&Math.hypot(q.p.x-z.p.x,q.p.y-z.p.y)<.52*(q.p.r+z.p.r)
 }))){if(edited)r.duplicate=true;return keepEdits()}
 const outside=r.boxes.flatMap((q,i)=>q?.outside?['D'+(i+1)]:[]);
 const gaps=r.boxes.flatMap((q,i)=>!onSource(q)&&t.points[i]?.status!=='skip'?['D'+(i+1)]:[]);
 r.holdReason=r.why||t.reason;
 r.auditOnly=[r.holdReason,gaps.length?'未确认 '+gaps.join('、'):'',outside.length?'裁窗越界 '+outside.join('、'):''].filter(Boolean).join(' · ')||'未通过完整定位';
 r.why=r.auditOnly;r.complete=false;r.tr.checked=false;
 return true
}

function measurementWarning(g,r,i,m){
 const prev=r&&i?diameter(g,readAt(r,r.boxes[i-1])):null,d=diameter(g,m);
 const mixed=m?.method==='手描轮廓'&&r?.boxes.some((q,j)=>j!==i&&readAt(r,q)?.circle);
 const jump=d>0&&prev>0&&Math.abs(d/prev-1)>.25;
 return [m?.warning,m?.reviewAccepted?'双层边缘已人工核对':'',jump?'相邻直径变化超过 25%，请核对两次轮廓':'',mixed?'本帧为手描等效径，同一轨迹含拟合圆径，请核对测量口径':''].filter(Boolean).join('，')
}
function checkGrowth(g,r){
 const diam=r.boxes.map(q=>diameter(g,readAt(r,q))),focus=dayScores(r),ordered=focus.filter(Number.isFinite).sort((a,b)=>a-b);
 const median=ordered.length===7?ordered[3]:null,floor=Math.max(.23,.60*(median||0));
 const low=[],missing=[],pending=[],down=[],flat=[],warning=[],excluded=[],uncertain=[],clipped=[];
 for(let i=0;i<7;i++){
  const d=diam[i],prev=diam[i-1],m=readAt(r,r.boxes[i]),day='D'+(i+1);
  if(!measureAt(r,r.boxes[i])){missing.push(day);continue}
  if(!Number.isFinite(focus[i])||focus[i]<floor)low.push(day);
  if(!m)pending.push(day);
  else if(!Number.isFinite(d)||d<=0)missing.push(day);
  if(m?.method==='人工排除')excluded.push(day);
  if(m?.needsReview&&!m.reviewAccepted)uncertain.push(day);
  if(wouldClip(g,r.boxes[i],m))clipped.push(day);
  const hint=measurementWarning(g,r,i,m);if(hint)warning.push(day+' '+hint);
  if(prev>0&&d>0&&d<=prev)(d===prev?flat:down).push('D'+i+'→'+day)
 }
 const reason=[r.auditOnly,...[[uncertain,'双层边缘待核对'],[clipped,'出图截断轮廓'],[pending,'待测'],[excluded,'人工排除'],[missing.filter(d=>!excluded.includes(d)),'缺测'],[down,'下降'],[flat,'持平'],[low,'清晰度低']].filter(([a])=>a.length).map(([a,name])=>name+' '+a.join('、'))].filter(Boolean).join(' · ');
 return {diam,focus,median,floor,low,missing,pending,down,flat,warning,uncertain,clipped,reason,pass:!reason&&diam.length===7}
}
function gradeRows(gs){
 for(const g of gs){
  const allRows=[...g.full,...g.weak],prior=allRows.filter(r=>r.complete||r.candidate).sort(Tracker.byFocus);
  const other=allRows.filter(r=>!r.complete&&!r.candidate);
  for(const r of other)if(r.auditOnly){delete r.auditOnly;r.why=r.holdReason||''}
  const excluded=[];
  g.candidates=prior;g.full=[];
  for(const r of prior){
   r.candidate=true;r.qc=checkGrowth(g,r);
   r.complete=r.qc.pass;
   r.why=r.complete?'':r.qc.reason;
   delete r.overall;delete r.localRank;
   (r.complete?g.full:excluded).push(r)
  }
  g.extras=other.filter(r=>assessExtra(g,r)).sort(Tracker.byFocus);
  for(const r of g.extras)r.qc=checkGrowth(g,r);
  g.weak=excluded.concat(g.extras,other.filter(r=>!r.auditOnly));
  for(const r of g.weak)r.tr.checked=false;
  for(const list of [g.full,g.weak])list.forEach((r,i)=>r.pos=i+1)
 }
}
function pendingGrowth(){return groups.some(g=>auditRows(g).some(r=>r.qc.pending.length))}
function chooseCurrent(){
 const n=optNum('amount');
 overview();
 for(const g of groups)for(const r of g.full)
  r.tr.checked=g.manualSet?!!r.tr.manualWanted:(isGlobal()?r.overall<=n:r.pos<=g.limit);
}
async function screenGrowth(){
 try{await measureCandidates(groups)}
 finally{
  gradeRows(groups);chooseCurrent();
  if(!boardView)review=!current().full.length;
  draw(true)
 }
}
function recheckGrowth(){
 if(pendingGrowth())return task('核对七次直径与对焦',screenGrowth)
}
function renderLedger(visible){
 const list=visible.flatMap(g=>auditRows(g).map(r=>({g,r}))).sort((a,b)=>Tracker.byFocus(a.r,b.r));
 show('ledger',list.length>0);const el=$('qcRows');el.innerHTML='';
 if(!list.length)return;
 const key=visible[0]?.files[0];if(!pendingGrowth()&&!list.some(o=>o.r.complete)&&$('ledger').lastScope!==key)$('ledger').open=true;
 $('ledger').lastScope=pendingGrowth()?null:key;
 el.innerHTML=list.map(({g,r},n)=>{
  const a=r.qc;
  return '<tr><td>'+esc(g.name)+' · '+esc(r.tr.uid)+(r.auditOnly?' · 仅复核':'')+'</td>'+a.diam.map((v,i)=>{
   const flag=a.low.includes('D'+(i+1)),bad=!v||v<=a.diam[i-1],hint=measurementWarning(g,r,i,readAt(r,r.boxes[i]));
   return '<td><button class="txt sm" data-row="'+n+'" data-day="'+i+'" style="color:'+(bad||hint?'#a0440a':'#056654')+'" title="'+esc(inputCaption(g.files[i]))+' · '+(v||'无有效直径')+' · 清晰分 '+marks(a.focus[i])+esc(hint?' · '+hint:'')+'">'+(v&&hint?'⚠ ':'')+(v?v.toFixed(2):'—')+(flag?' *':'')+'</button></td>'
  }).join('')+'<td style="text-align:left">'+esc(a.reason||'通过 · 清晰度排名 '+r.overall)+'</td></tr>'
 }).join('');
 el.onclick=e=>{
  const o=list[e.target.dataset.row];
  if(o&&!working)openEditor(o.g,o.r,Number(e.target.dataset.day))
 }
}
function inputCaption(file){
 return [file.pptHeading,file.name,(known(file).date||'').replace('T',' ')].filter(Boolean).join(' · ')
}
function inputTiming(g,i){
 const a=i&&known(g.files[i-1]).date,b=known(g.files[i]).date;
 const sameDate=!!(a&&b&&a.slice(0,10)===b.slice(0,10));
 if(!i||!a||!b||!a.includes('T')||!b.includes('T')||zoned(a)!==zoned(b))
  return {sameDate,hours:null};
 const span=(shotClock(b)-shotClock(a))/3600000;
 return {sameDate,hours:Number.isFinite(span)?span:null}
}
// Preserve the chosen order. Only explicit time labels and recorded timestamps
// are evidence of chronology. Bare file counters and file modification time are not.
function timeTag(file){
 const header=file.pptHeading||'',s=(header||file.name.replace(/\.[^.]*$/,'')).normalize('NFKC').toLowerCase().trim();
 let a=s.match(/(?:^|[^a-z])day[\s_-]*(\d+(?:\.\d+)?)(?![a-z0-9])/)
      ||s.match(/(?:第\s*)?(\d+(?:\.\d+)?)\s*(?:天|日)/);
 if(a)return ['day',+a[1]];
 const broad=header&&s.match(/^(\d{4})[-.](\d{1,2})[-.](\d{1,2})$/);
 if(broad)return ['date',+broad[1]*10000 + +broad[2]*100 + +broad[3]];
 if(header){
  a=s.match(/^([dht])[\s_-]*(\d+(?:\.\d+)?)$/);
  if(a)return [a[1]==='d'?'day':a[1],+a[2]];
  a=s.match(/^(?:第\s*)?(\d+(?:\.\d+)?)\s*(d|days?|小时|h|hrs?|min)$/);
  if(a)return [/^d/.test(a[2])?'day':a[2]==='min'?'min':'h',+a[1]];
  return null
 }
 // D03 can also be a well number. Do not flag an invariant bare well token.
 const d=[...s.matchAll(/(?:^|[^a-z0-9])d[\s_-]*(\d{1,3})(?![a-z0-9])/g)].at(-1);
 return d?['short',+d[1]]:null
}
function sequenceIssue(g){
 const notes=[],files=g.files,head=files.some(f=>f.pptHeading),tag=files.map(timeTag);
 const present=tag.filter(Boolean),source=head?'PPTX 时间标签':'文件名时间标签';
 const bare=present.every(t=>t[0]==='short')&&new Set(present.map(t=>t[1])).size===1;
 if(present.length&&!bare&&(head||present.length>=4)){
  const units=new Set(present.map(t=>t[0]==='short'?'day':t[0]));
  if(present.length<files.length)notes.push(source+'不全');
  if(units.size>1)notes.push(source+'单位混用');
  else{
   const v=present.map(t=>t[1]),problems=[];
   if(new Set(v).size<v.length)problems.push('重复');
   if(v.some((n,i)=>i&&n<v[i-1]))problems.push('倒序');
   if(!problems.includes('倒序')&&units.has('day')&&v.every(Number.isInteger)&&v.some((n,i)=>i&&n-v[i-1]>1))problems.push('跳号');
   if(problems.length)notes.push(source+problems.join('、')+'（'+tag.map(t=>t?t[1]:'?').join(' → ')+'）')
  }
 }
 const dates=files.map(f=>known(f).date||'');
 let reverse='',mixed=false;
 for(let j=1;j<dates.length;j++)for(let i=0;i<j;i++){
  const a=dates[i],b=dates[j];if(!a||!b)continue;
  const full=a.includes('T')&&b.includes('T');
  if(full&&zoned(a)!==zoned(b)){mixed=true;continue}
  if(!reverse&&(full?shotClock(a)>shotClock(b):a.slice(0,10)>b.slice(0,10)))reverse='D'+(i+1)+' 晚于 D'+(j+1)
 }
 if(reverse)notes.push('采集时间逆序（'+reverse+'）');
 if(mixed)notes.push('采集时间的时区标注不一致');
 return notes.join('，')
}
function sequenceSummary(gs){
 const issues=new Map();
 for(const g of gs){
  const issue=sequenceIssue(g);if(!issue)continue;
  if(!issues.has(issue))issues.set(issue,[]);
  issues.get(issue).push(g.name)
 }
 return Array.from(issues,([issue,names])=>names.slice(0,3).join('、')+(names.length>3?' 等 '+names.length+' 组':'')+'　'+issue+'。').join(' ')
}
const confirmedOrders=new WeakMap();
function confirmOrder(gs){
 const pending=gs.filter(g=>{
  const previous=confirmedOrders.get(g),issue=sequenceIssue(g);
  return issue&&(!previous||previous.issue!==issue||previous.files.length!==g.files.length||g.files.some((f,i)=>f!==previous.files[i]))
 });
 if(!pending.length)return true;
 const message=sequenceSummary(pending);
 if(!confirm('输入顺序需要核对。\n'+message+'\n\n增长筛选按当前顺序计算。确认仍按此顺序分析？取消可返回核对，不会改变顺序。')){
  notice('未开始分析。请核对时间标签和采集时间，调整顺序或重新导入。');return false
 }
 for(const g of pending)confirmedOrders.set(g,{issue:sequenceIssue(g),files:g.files.slice()});
 return true
}
function timingNotice(gs){
 const pairs=new Map();
 for(const g of gs)for(let i=1;i<g.files.length;i++){
  const {sameDate,hours}=inputTiming(g,i);
  if(!sameDate)continue;
  if(!pairs.has(i))pairs.set(i,[]);
  pairs.get(i).push(hours)
 }
 const notes=[],issue=sequenceSummary(gs);
 if(issue)notes.push(issue+'按输入顺序计算，请核对。');
 for(const [i,values] of pairs){
  const measured=values.filter(Number.isFinite),span=measured.length===values.length&&Math.min(...measured)>=0;
  let interval='';
  if(span){
   const a=Math.min(...measured).toFixed(2),b=Math.max(...measured).toFixed(2);
   interval='，间隔约 '+(a===b?a:a+'–'+b)+' 小时'
  }
  notes.push((values.length===gs.length?'':values.length+' 个视野的 ')+'D'+i+'、D'+(i+1)+' 在同一天'+interval+'。')
 }
 if(pairs.size)notes.push('Day 1–7 表示输入次序，实际间隔见“视野与时间 CSV”。');
 return notes.join('')
}
function inputAuditCSV(gs=groups){
 const out=[['视野编号','视野','时点','PPTX 文件','PPTX 时间标题','源文件','原始时间','时间来源','距前次_小时','与前次同日','原图宽_px','原图高_px','本组标定_µm每像素','标定来源','本帧定位点数','纳入主要配准序列','本帧有效直径数_完整候选','视野轨迹总数','视野完整候选数','完整候选已核查数','视野通过数','视野未入选轨迹总数','视野已选数','视野核查状态','补充复核记录数','可定位至少五次的轨迹数','七次均定位的轨迹数','完整居中视野外的复核数','局部配准区数','详细核查总数','七次直径齐全_含仅复核','七次齐全且末次高于首次_含仅复核','视野未通过或待复核数','视野合格未选数','输入时序提示']];
 for(const g of gs){
  const candidates=g.candidates||[],waiting=auditRows(g).filter(r=>r.qc.pending.length).length;
  const counts=[g.pool.length,candidates.length,candidates.filter(r=>!r.qc.pending.length).length,g.full.length,g.pool.length-selected(g).length,selected(g).length,
    waiting?'核查未完成':!candidates.length?'无完整候选':!g.full.length?'无合格轨迹':'核查完成'];
  g.files.forEach((file,i)=>{
   const info=known(file),{sameDate,hours}=inputTiming(g,i);
   out.push([groups.indexOf(g)+1,g.name,'D'+(i+1),file.pptName,file.pptHeading,file.name,info.date,info.dateSource,hours,
    i&&info.date&&known(g.files[i-1]).date?(sameDate?'是':'否'):'',
    info.originalWidth??info.width,info.originalHeight??info.height,g.um,info.um?'OME':'手动',
    g.frames[i].spots.length,g.graph.main.includes(i)?'是':'否',candidates.filter(r=>r.qc.diam[i]>0).length,...counts,(g.extras||[]).length,g.pool.filter(t=>t.count>=5).length,g.pool.filter(t=>t.count===7).length,(g.extras||[]).filter(r=>r.boxes.some(q=>q?.outside)).length,g.graph.zones?.length||0,auditRows(g).length,auditRows(g).filter(r=>r.qc.diam.every(d=>d>0)).length,auditRows(g).filter(r=>r.qc.diam.every(d=>d>0)&&r.qc.diam[6]>r.qc.diam[0]).length,g.weak.length,g.full.length-selected(g).length,sequenceIssue(g)])
  })
 }
 return csv(out)
}
$('inputAudit').onclick=()=>download(new Blob([inputAuditCSV()],{type:'text/csv;charset=utf-8'}),'微序_视野与时间.csv');
// Per-analysis append-only review journal, independent of the current ranking.
let reviewSequence=0;
function reviewSnapshot(g,i,p){
 const f=g.files[i],o=f.rect||{x:0,y:0},s=g.frames[i].s;
 const m=p?.measure,excluded=p?.status==='skip',active=!excluded&&p?.status!=='review';
 const status=({seed:'追踪起点',ok:'已定位',review:'待确认',manual:'人工定位',skip:'已排除'})[p?.status]||'未定位';
 const d=active?diameter(g,m):null;
 return [status,p?.confirmed?'是':'否',p?(p.x+.5)*s+o.x:null,p?(p.y+.5)*s+o.y:null,
  excluded?'排除此帧':m?.method||'',d,active&&m?.pixels!=null?m.pixels:null,
  active&&m?.circle?m.circle.r:null,active&&m?.circle?m.circle.x+o.x:null,active&&m?.circle?m.circle.y+o.y:null,
  excluded?'':m?.warning||'',active&&m?.reviewAccepted?'是':'否']
}
function recordReview(g,t,i,action,before){
 const p=t.points[i],file=g.files[i],m=p?.measure;
 if(action==='确认本帧'&&m?.reviewAccepted&&m!==before?.measure)action='确认双层边缘';
 if(!action||action==='确认本帧'){
  if(!edit?.r)action='手动新增目标';
  else if(p?.status==='skip')action='排除此帧';
  else if(m?.method==='人工排除')action='不计直径';
  else if(m?.method==='手描轮廓'&&m!==before?.measure)action='确认手描';
  else if(!before||before.status==='skip'||Math.hypot(before.x-p.x,before.y-p.y)>.001)action='重新定位';
  else if(m&&m!==before.measure)action='确认重测';
  else action='确认本帧'
 }
 // Freeze scalar snapshots now. Remeasuring and switching algorithms mutate the track.
 const row=[++reviewSequence,new Date().toISOString(),groups.indexOf(g)+1,g.name,t.uid,'D'+(i+1),file.name,
   known(file).date||'',action,measurementKey(),g.um,g.px,...reviewSnapshot(g,i,before),...reviewSnapshot(g,i,p)];
 (g.reviewHistory??=[]).push(Object.freeze(row));
 t.reviewed=true
}
function reviewHistoryCount(gs=groups){
 return gs.reduce((n,g)=>n+(g.reviewHistory?.length||0),0)
}
function reviewHistoryCSV(gs=groups){
 const cols=['状态','人工确认','原图追踪中心X_px','原图追踪中心Y_px','测量方法','有效直径_µm','掩膜像素数','拟合半径_px','原图拟合圆心X_px','原图拟合圆心Y_px','测量提示','双层边缘人工认可'];
 const head=['事件序号','操作时间_UTC','视野编号','视野','目标','时点','源文件','原始采集时间','操作','操作时算法','标定_µm每像素','裁图边长_px',...['变更前','变更后'].flatMap(k=>cols.map(c=>k+'_'+c))];
 return csv([head,...gs.flatMap(g=>g.reviewHistory||[]).sort((a,b)=>a[0]-b[0])])
}
function screeningCSV(gs=groups){
 const days=Array.from({length:7},(_,i)=>'D'+(i+1));
 const out=[['视野编号','视野','目标','筛选模式','清晰度顺序','七日清晰分','连续增长及对焦核查','排除原因','当前名次','已选',...days.map(x=>x+'_直径_µm'),...days.map(x=>x+'_清晰分'),'清晰分中位数','低清晰时点','下降区间','持平区间','缺测','待测','轮廓提醒','手动修订时点',...days.map(x=>x+'_采集时间'),'清晰度下限_未舍入',...days.map(x=>x+'_清晰分_未舍入'),'类别','搜寻方法','支持起点','局部区','局部一致度','相似度','已定位次数','边界不足时点','未确认时点','相邻双向核对最大偏差_px',...days.flatMap(x=>[x+'_原始文件',x+'_中心X_px',x+'_中心Y_px',x+'_测量方法',...(usingOuter()?[...fitColumns(x+'_'),x+'_手描像素数']:[x+'_模型分数',x+'_掩膜像素数']),x+'_外缘拟合参考直径_µm',x+(usingOuter()?'_参考径向支持比例':'_径向支持比例')]),...days.map(x=>x+'_相对D1_%'),...days.map(x=>x+'_相对D1净变化_%'),'人工操作次数','最后操作时间_UTC','仅保留已有测量','D1锚点相关性','相邻中心平均相关性']];
 overview();
 const list=gs.flatMap(g=>auditRows(g).map(r=>({g,r}))).sort((a,b)=>Tracker.byFocus(a.r,b.r));
 for(const [k,{g,r}] of list.entries()){
  const v=checkGrowth(g,r),events=(g.reviewHistory||[]).filter(x=>x[4]===r.tr.uid);
  out.push([groups.indexOf(g)+1,g.name,r.tr.uid,'严格递增',k+1,marks(r.score),v.pending.length?'未完成':v.pass?'通过':'未通过',v.reason,r.overall??null,r.tr.checked?'是':'否',...v.diam,...v.focus.map(marks),marks(v.median),...[v.low,v.down,v.flat,v.missing,v.pending,v.warning].map(a=>a.join('、')),r.boxes.map((q,i)=>q?.p&&(q.p.confirmed||q.p.status==='manual')?days[i]:'').filter(Boolean).join('、'),...g.files.map(f=>known(f).date||''),v.floor*100,...v.focus.map(x=>Number.isFinite(x)?100*x:null),r.auditOnly?'仅复核':'完整候选',r.tr.custom?'手动':r.tr.extended?'多起点补充':'主搜索',r.tr.supportDays?.join('、')||r.tr.seed+1,r.zone,r.consistency,r.tr.similarity,r.tr.count,r.boxes.flatMap((q,i)=>q?.outside?[days[i]]:[]).join('、'),r.boxes.flatMap((q,i)=>onSource(q)?[]:[days[i]]).join('、'),r.tr.changedCentre?null:r.tr.maxBidirectionalError,
   ...r.boxes.flatMap((q,i)=>{
    const m=readAt(r,q),f=g.files[i],a=measureAt(r,q)?originalXY(f,q):null,rim=a&&q.p.rim;
    return [f.name,a?.x,a?.y,m?.method,...(usingOuter()?fitValues(m,f):[m?.prob]),m?.pixels,rim?2*g.um*rim.r:null,rim?.support]
   }),...v.diam.map(d=>d&&v.diam[0]?100*d/v.diam[0]:null),...v.diam.map(d=>d&&v.diam[0]?100*(d/v.diam[0]-1):null),events.length,events.at(-1)?.[1],r.historyOnly?'是':'否',r.tr.coreDirect,r.tr.coreAvg])
 }
 return csv(out)
}
$('audit').onclick=()=>download(new Blob([screeningCSV()],{type:'text/csv;charset=utf-8'}),'微序3.8_增长与对焦核查.csv');
function setRanking(){
 validate();for(const g of groups)protectDrawings(g,config(g));
 for(const g of groups)rerank(g,false);excludeOverlaps(groups);gradeRows(groups)
}
// Reduced samples only identify possible duplicates. Confirm every matched pair
// with decoded full-resolution pixels before blocking a repeated field.
async function checkRepeatedField(source,frames,prior){
 const match=(a,b)=>a.w0===b.w0&&a.h0===b.h0&&a.g.length===b.g.length&&a.g.every((v,i)=>v===b.g[i]);
 for(let a=0;a<frames.length;a++)for(let b=0;b<a;b++){
  if(match(frames[a],frames[b])&&await sameImage(source.files[a],source.files[b]))
   throw Error('Day '+(b+1)+' 与 Day '+(a+1)+' 在 8 位分析图上完全相同，请检查重复输入及原图位深。')
 }
 for(const g of prior){
  const used=new Set();
  for(let a=0;a<frames.length;a++){
   for(let b=0;b<g.frames.length;b++){
    if(used.has(b)||!match(frames[a],g.frames[b]))continue;
    if(await sameImage(source.files[a],g.files[b])){used.add(b);break}
   }
   if(used.size!==a+1)break
  }
  if(used.size===7)throw Error('与「'+g.name+'」的七张分析图全部重复。请移除重复视野或核实原图与位深。')
 }
}
async function analyzeAll(){
 if(!staged.length||staged.some(g=>!completeInput(g.files)))return notice('每组必须正好 7 张图像。');
 if(!confirmOrder(staged)||!askReset())return;
 await task('分析七日序列',async()=>{
  validate();const result=[];
  const batch=large?await bigSources():{sources:staged,next:null};
  for(let i=0;i<batch.sources.length;i++){
   const source=batch.sources[i],frames=[],thumb=[],warnings=new Set();
   try{
    for(let j=0;j<7;j++){
     const file=source.files[j];progress('读取并定位候选',source.name+'　·　Day '+(j+1)+' / 7',(i+j/10)/batch.sources.length);
     await delay(8);
     const c=await load(file),info=known(file);
     if(info.warning)warnings.add(info.warning);
     const f=Tracker.inspect(c.width,c.height,ctx(c).getImageData(0,0,c.width,c.height).data);
     thumb.push(reduced(c,Math.min(large?430:760,c.width)));frames.push(f)
    }
    if(!large)await checkRepeatedField(source,frames,result);
    const conf=config(source);progress('核对局部区与单球清晰度',source.name+'　·　'+(i+1)+' / '+batch.sources.length,(i+.74)/batch.sources.length);await delay(20);
    const {graph,pool}=Tracker.analyze(frames);
    for(let f of frames){delete f.coarse;delete f.raw;delete f.tex}
    pool.forEach((t,k)=>{t.uid='T'+pad(k+1);t.initial=t.points.map(q=>q&&{...q})});
    const g={...source,...conf,frames,graph,pool,thumb,warnings:[...warnings],limit:optNum('amount'),custom:0};
    rerank(g);result.push(g)
   }catch(e){throw Error(source.name+'　'+e.message)}
  }
  progress('整理候选','准备核查七次直径',1);await delay(12);if(cancelled)return;
  excludeOverlaps(result);gradeRows(result);
  groups=result;plan=batch.next;gi=0;boardView=groups.length>1;zoneFilter='';showZone=false;chooseN();review=!boardView&&!groups[0].full.length;all=false;zoom=true;notice('');show('staging',false);stage();if(large){show('sceneView');pickDay=0}window.scrollTo(0,0);
  await screenGrowth()
 })
}
$('run').onclick=analyzeAll;
const eligible=q=>q&&!q.bad&&q.p.status!=='review'&&q.p.status!=='skip';
function accepted(g,r){
 return !!(r&&r.complete&&!r.duplicate&&r.boxes.length===7&&r.boxes.every(eligible)&&checkGrowth(g,r).pass)
}
const selected=g=>g.full.filter(r=>r.tr.checked&&accepted(g,r));
function verifySelection(gs,row=null){
 assertCurrent(gs);
 if(pendingGrowth())throw Error('请先完成七次测量核查。');
 for(const g of gs){
  if(!groups.includes(g))throw Error('分析已更新，请重新选择。');
  const list=row?[row]:g.full.filter(r=>r.tr.checked);
  for(const r of list)if(!g.full.includes(r)||!accepted(g,r))
   throw Error('这条轨迹未通过七次增长与对焦核查，不能导出。')
 }
}
function mkCanvas(src,q,size){
 const out=cv(size),k=ctx(out);k.imageSmoothingEnabled=false;k.drawImage(src,-q.left,-q.top);k.imageSmoothingEnabled=true;return out
}
function scaleGeometry(w,g,um=+$('ruler').value){
 if(!um)return null;
 const L=um/g.um*(w/g.px),space=Math.max(4,w*.038),x=w-space-L,t=Math.max(2,w*.009),y=w-space-t;
 const font=Math.max(8,w*.036),str=um+' µm',border=Math.max(1,w*.0025);
 const pos=Math.min(w-space-2.02*font,x+L/2);
 return {L,x,y,t,font,str,border,pos,ty:y-w*.009-.20*font}
}
function scale(c,g,um=+$('ruler').value){
 const b=scaleGeometry(c.width,g,um);if(!b)return;
 const k=ctx(c),{L,x,y,t,font,str,border,pos,ty}=b;
 k.save();k.font='600 '+font+'px Arial,sans-serif';k.textAlign='center';k.textBaseline='alphabetic';k.lineJoin='round';
 k.fillStyle='#11211ee6';k.fillRect(x-border,y-border,L+border*2,t+border*2);
 k.lineWidth=border*2.4;k.strokeStyle='#10201ef2';k.strokeText(str,pos,ty);
 k.fillStyle='white';k.fillText(str,pos,ty);k.fillRect(x,y,L,t);k.restore()
}
function stroke(k,poly,tx=0,ty=0,mag=1,col='#00ebbb',width=1.6,open=false){
 if(!poly||!poly.length)return;
 k.save();k.beginPath();poly.forEach(([x,y],i)=>k[i?'lineTo':'moveTo']((x-tx)*mag,(y-ty)*mag));if(!open)k.closePath();
 k.lineJoin=k.lineCap='round';k.strokeStyle='#002b2980';k.lineWidth=width+1.4;k.stroke();k.strokeStyle=col;k.lineWidth=width;k.stroke();k.restore()
}
function area(poly){return Math.abs(poly.reduce((v,[x,y],i)=>{let q=poly[(i+1)%poly.length];return v+x*q[1]-q[0]*y},0))/2}

function getM(q){return eligible(q)?q.p.measure:null}
async function measureCandidates(gs){
 assertCurrent(gs);
 for(let g of gs){
  const list=auditRows(g),parallel=g.px>1800?1:2;
  for(let j=0;j<7;j++){
   const waiting=list.filter(r=>measureAt(r,r.boxes[j])&&!readAt(r,r.boxes[j]));
   if(!waiting.length)continue;
   progress('测量单个目标',g.name+'　·　Day '+(j+1)+' / 7',(gs.indexOf(g)+j/7)/gs.length);
   await delay(4);
   const c=await load(g.files[j]);
   for(let k=0;k<waiting.length;k+=parallel){
    progress('核对七次直径与对焦',g.name+' · Day '+(j+1)+' / 7　'+(k+1)+' / '+waiting.length,(gs.indexOf(g)+(j+k/waiting.length)/7)/gs.length);
    const batch=waiting.slice(k,k+parallel);
    if(usingOuter()){
     // Circle fitting is synchronous. Commit each result directly to its own tracked point.
     for(const r of batch){
      const q=r.boxes[j];
      q.p.measure=fittedOuter(c,q,g,j);
      centerCrop(g,r,j)
     }
    }else{
     await Promise.all(batch.map(async r=>{const q=r.boxes[j];q.p.measure=await measure(c,q,g,j);centerCrop(g,r,j)}))
    }
   }
  }
 }
}
let boardView=true,zoneFilter='',showZone=false;
const isGlobal=()=>$('scope').value==='global';
const marks=x=>Number.isFinite(x)?(x*100).toFixed(1):'—';
const dayScores=r=>r.boxes.map(q=>measureAt(r,q)&&q.p.optics?q.p.optics.clarity:null);
function overview(){
 const records=groups.flatMap((g,i)=>g.full.map(r=>({g,r,i})));
 records.sort((a,b)=>Tracker.byFocus(a.r,b.r)||a.i-b.i||a.r.pos-b.r.pos);
 const counts=new Map();
 records.forEach(({r,i},j)=>{
  const k=i+'/'+r.zone;
  r.overall=j+1;r.localRank=(counts.get(k)||0)+1;counts.set(k,r.localRank)
 });
 return records
}
function leaderboard(gs=groups){
 return overview().filter(x=>gs.includes(x.g)).map(({g,r,i})=>({
  overall:r.overall,group:pad(i+1)+' '+g.name,zone:r.zone,id:r.tr.uid,localRank:r.localRank,rank:r.pos,checked:r.tr.checked,
  sharpness:r.tr.sharpness,daily:dayScores(r),similarity:r.tr.similarity,consistency:r.consistency,clean:r.clean,score:r.score
 }))
}
function chooseN(g=null){
 if(isGlobal())g=null;
 for(const field of g?[g]:groups){
  field.manualSet=false;
  for(const r of [...field.full,...field.weak]){r.tr.checked=false;delete r.tr.manualWanted}
 }
 chooseCurrent()
}
function pinSelection(g){
 for(const field of isGlobal()?groups:[g]){
  if(field.manualSet)continue;
  field.manualSet=true;
  for(const row of [...field.full,...field.weak])row.tr.manualWanted=!!row.tr.checked
 }
}
function csvBoard(gs=groups){
 const table=[['总名次','视野','局部区','目标','区内名次','组内名次','是否选中','七日清晰分','最弱时间点','最低清晰分',...Array.from({length:7},(_,j)=>'Day '+(j+1)),'同球相似分','局部一致分','背景干净分','排序分']];
 for(const a of leaderboard(gs)){
  const d=a.daily.filter(Number.isFinite),m=d.length?Math.min(...d):null;
  table.push([a.overall,a.group,a.zone,a.id,a.localRank,a.rank,a.checked?'是':'否',marks(a.sharpness),a.daily.map((v,i)=>m!=null&&m===v?'Day '+(i+1):'').filter(Boolean).join('、'),marks(m),...a.daily.map(marks),marks(a.similarity),marks(a.consistency),marks(a.clean),marks(a.score)])
 }
 return csv(table)
}
$('scoreExport').onclick=()=>download(new Blob([csvBoard()],{type:'text/csv;charset=utf-8'}),'微序_全部候选排名.csv');
$('zoneToggle').onclick=()=>{showZone=!showZone;draw(true)};
$('scope').onchange=()=>{
 if(!groups.length)return;
 boardView=groups.length>1;review=false;zoneFilter='';reselect()
};
$('zoneFilter').onchange=()=>{zoneFilter=$('zoneFilter').value;all=!!zoneFilter;draw()};
function zoneTile(c,g,q,r,i){
 const z=g.graph.zones.find(z=>z.id===r.zone);
 if(!z)return renderTile(c,g,q,i,true,r);
 const p=z.points[i],k=ctx(c),u=c.width/z.side;
 if(!p)return renderTile(c,g,q,i,true,r);
 k.fillStyle='#d8e5e2';k.fillRect(0,0,c.width,c.height);k.save();
 k.translate(c.width/2,c.height/2);k.rotate(-p.angle);k.scale(u,u);k.translate(-p.x,-p.y);
 k.drawImage(g.thumb[i],0,0,g.frames[i].w0,g.frames[i].h0);
 k.beginPath();k.arc(q.x,q.y,Math.max(q.p.r*g.frames[i].s*1.19,8/u),0,2*Math.PI);k.strokeStyle='#082e35';k.lineWidth=3.5/u;k.stroke();
 k.strokeStyle='#65ffca';k.lineWidth=1.85/u;k.stroke();k.restore()
}

// One row per initial trajectory and timepoint. A blank is never a zero.
function allPointsCSV(gs=groups){
 const rows=[['视野编号','视野','轨迹ID','时点','原图文件','采集时间','时间来源','距前次_小时','主配准','类别','定位状态','进入选图','已选','选图或复核原因','读数状态','直径_µm','相对D1净变化_%','测量方法','标定_µm每像素','原图追踪X_px','原图追踪Y_px','追踪初始半径_px','原图裁图中心X_px','原图裁图中心Y_px','出图边长_px','出图越界','原图分析窗左_px','原图分析窗上_px','分析窗宽_px','计入像素','扣除邻球像素','模型分数','原图拟合中心X_px','原图拟合中心Y_px','拟合半径_px','拟合支持比例','清晰分','低清晰','双层边缘','双层边缘人工认可','轮廓说明','算法设定','复核次数','版本']];
 for(const g of gs){
  const byTrack=new Map([...g.full,...g.weak].map(r=>[r.tr,r])),audited=new Set(auditRows(g)),picked=new Set(selected(g));
  for(const tr of g.pool){
   const r=byTrack.get(tr),active=audited.has(r),v=active?checkGrowth(g,r):null;
   const counts=Array(7).fill(0);
   for(const evt of g.reviewHistory||[])if(evt[4]===tr.uid)counts[+evt[5].slice(1)-1]++;
   for(let i=0;i<7;i++){
    const file=g.files[i],meta=known(file),o=file.rect||{x:0,y:0},q=r.boxes[i],p=tr.points[i],s=g.frames[i].s;
    const m=active?readAt(r,q):null,d=v?.diam[i],a=originalXY(file,q),c=m?.circle,w=m?.analysisWindow;
    const status=p?.status==='skip'?'已排除':!p?'未定位':p.status==='review'?'位置待核':p.status==='manual'?'人工定位':'已定位';
    const state=p?.status==='skip'?'已排除':!active?'未纳入逐帧核查':m?.method==='人工排除'?'人工不计直径':!measureAt(r,q)?'无可核对测量':!m?'待测':!d?'缺测':m.needsReview&&!m.reviewAccepted?'双层待核':measurementWarning(g,r,i,m)?'有提醒':'有读数';
    rows.push([groups.indexOf(g)+1,g.name,tr.uid,'D'+(i+1),file.name,meta.date,meta.dateSource,inputTiming(g,i).hours,g.graph.main.includes(i)?'是':'否',
     active?r.auditOnly?'仅复核':'完整候选':'其他轨迹',status,v?.pass?'是':'否',picked.has(r)?'是':'否',v?.reason||r.why||tr.reason||(!active?'定位或裁图未通过':''),state,d,d&&v?.diam[0]?100*(d/v.diam[0]-1):null,m?.method,g.um,
     p?(p.x+.5)*s+o.x:null,p?(p.y+.5)*s+o.y:null,p?p.r*s:null,a?.x,a?.y,g.px,q?q.outside?'是':'否':'',
     w?w.left+o.x:null,w?w.top+o.y:null,w?.w,m?.pixels,m?.overlapPixels,m?.prob,c?c.x+o.x:null,c?c.y+o.y:null,c?.r,c?.support,
     v?.focus[i]!=null?100*v.focus[i]:null,v?.focus[i]!=null?v.low.includes('D'+(i+1))?'是':'否':'',m?.needsReview?'是':'',m?.reviewAccepted?'是':'',m?measurementWarning(g,r,i,m):'',measurementKey(),counts[i],'3.8'])
   }
  }
 }
 return csv(rows)
}
function auditGeometry(gs){
 return JSON.stringify({version:'3.8',units:'px',note:'逐帧核查数据，含未入选。坐标相对原始全图，左上角为原点，像素中心坐标为半整数。多边形为预测或手描边界。重叠时 maskRLE 为计量依据，included 和 excluded 按 [原图行索引,起列索引,连续像素数] 给出。',fields:gs.map(g=>({
  id:groups.indexOf(g)+1,field:g.name,umPerPx:g.um,analysis:measurementKey(),exportSidePx:g.px,
  frames:g.files.map((file,i)=>({day:i+1,file:file.name,time:known(file).date||null})),
  tracks:auditRows(g).map(r=>({id:r.tr.uid,category:r.auditOnly?'仅复核':'完整候选',selected:!!r.tr.checked,reason:r.qc.reason,days:r.boxes.map((q,i)=>{
   const m=readAt(r,q),o=g.files[i].rect||{x:0,y:0};
   if(!m)return null;
   const c=m.circle;
   return {day:i+1,method:m.method,diameterUm:diameter(g,m),warning:measurementWarning(g,r,i,m),reviewAccepted:!!m.reviewAccepted,ambiguity:m.ambiguity,pixels:m.pixels,overlap:m.overlapPixels,
    polygon:m.poly?.map(([x,y])=>[x+o.x,y+o.y]),circle:c?{...c,x:c.x+o.x,y:c.y+o.y}:undefined,
    maskRLE:m.maskRLE&&Object.fromEntries(Object.entries(m.maskRLE).map(([k,runs])=>[k,runs.map(([y,x,n])=>[y+o.y,x+o.x,n])]))}
  })}))
 }))})
}
$('allPoints').onclick=()=>download(new Blob([allPointsCSV()],{type:'text/csv;charset=utf-8'}),'微序3.8_全轨迹逐帧.csv');
$('historyCsv').onclick=()=>download(new Blob([reviewHistoryCSV()],{type:'text/csv;charset=utf-8'}),'微序3.8_人工操作日志.csv');
$('auditBundle').onclick=()=>task('导出复核数据',async()=>{
 const z=new LocalZip();
 await z.add('全轨迹逐帧.csv',allPointsCSV());
 await z.add('人工操作日志.csv',reviewHistoryCSV());
 await z.add('增长与对焦核查.csv',screeningCSV());
 await z.add('视野与时间.csv',inputAuditCSV());
 await z.add('核查轮廓.json',auditGeometry(groups));
 await z.add('说明.txt','微序 3.8。全轨迹表包含每条初始轨迹与后续手动目标，每个时点一行，含未入选、可能重复及未测记录。请按视野编号和轨迹 ID 配对。未测与未定位均留空，不能按 0 计算或视作独立样本。仅复核的值不可直接用于统计。核查轮廓只含纳入详细核查的轨迹，坐标以原始全图为准。人工日志仅覆盖当前分析批次。保留原始输入，勿仅凭拟合支持率判断边界。');
 download(z.finish(),'微序3.8_复核数据.zip')
});

function summary(){
 txt('historyCsv','人工日志 ('+reviewHistoryCount()+')');
 $('historyCsv').disabled=!reviewHistoryCount();
 $('allPoints').disabled=$('auditBundle').disabled=false;
 if(large&&plan&&!$('sceneView').hidden)paintMap();
 let n=0,caution=0;
 for(const g of groups)for(const r of selected(g)){
  n++;r.boxes.forEach((q,i)=>{if(photoNote(g,r,i,getM(q)).caution)caution++})
 }
 const p=7*n;
 txt('settingsHint',(groups.some(g=>g.manualSet)?'含手选 · ':'')+(isGlobal()?'全批合并 · ':'各组独立 · ')+'已选 '+n+' 个目标 · '+p+' 张裁图'+(caution?' · '+caution+' 张轮廓需复核':''));
 try{assertCurrent(groups)}catch(e){
  txt('settingsHint',e.message);
  for(const id of ['excel','save','saveView','exportFigures','measure','scoreExport','audit','inputAudit','reviewBook','allPoints','auditBundle'])$(id).disabled=true;
  return
 }
 $('inputAudit').disabled=false;
 $('audit').disabled=!groups.some(g=>auditRows(g).length);$('reviewBook').disabled=$('audit').disabled||pendingGrowth();
 $('scoreExport').disabled=!groups.some(g=>g.full.length);
 if(pendingGrowth()){
  txt('settingsHint','七次核查尚未完成，继续核查后才会确定最终排名。');
  for(const id of ['excel','save','saveView','exportFigures','scoreExport'])$(id).disabled=true;
  $('measure').disabled=false;txt('measure','继续核查');show('measure');return
 }
 show('measure',false);
 $('excel').disabled=$('exportFigures').disabled=$('save').disabled=!p;
 $('saveView').disabled=!selected(current()).length;
 txt('saveView','当前视野 ('+selected(current()).length+')')
}
function stat(label,v){
 const a=marks(v);return '<div class="metric"><span>'+label+'</span><div class="meter"><i style="width:'+a+'%"></i></div><span class="mono">'+a+'</span></div>'
}
// Crops for screen review come from source pixels. Keep only a bounded number
// of rendered windows, independent of the crops exported for measurement.
const nativeTiles=new WeakMap();
const seriesSpan=(g,t)=>Math.min(g.px,Math.max(g.frames[0].s*45,...t.points.map(p=>p?4.15*p.r*g.frames[0].s:0)));
function paintNative(src,q,size,tx,ty){
 const c=cv(224),k=ctx(c);
 k.imageSmoothingQuality='high';k.fillStyle='#e3ebe8';k.fillRect(0,0,c.width,c.width);
 k.drawImage(src,tx,ty,size,size,0,0,c.width,c.width);
 nativeTiles.set(q.p,{size,c,tx,ty});
 return c
}
let tileRevision=0;
async function refreshMissing(list,rev){
 if(!list.size)return;
 await delay(25);
 for(const [f,jobs] of list){
  if(rev!==tileRevision)return;
  try{
   const src=await load(f);
   if(rev!==tileRevision)return;
   for(const {c,g,q,i,r,size,tx,ty,focus} of jobs){
    if(!c.isConnected)continue;
    paintNative(src,q,size,tx,ty);renderTile(c,g,q,i,focus,r)
   }
  }catch(e){notice('预览无法读取原图，请核对文件。'+e.message);return}
  await delay(3)
 }
}

function renderTile(c,g,q,i,focus,row=null,lazy=null){
 const f=g.frames[i],thumb=g.thumb[i],sx=thumb.width/f.w0,sy=thumb.height/f.h0,w=c.width;
 const size=focus?seriesSpan(g,row?.tr||{points:[q.p]}):g.px,tx=focus?q.x-size/2:q.left,ty=focus?q.y-size/2:q.top,k=ctx(c);
 k.fillStyle='#e3ebe8';k.fillRect(0,0,w,w);
 const cached=nativeTiles.get(q.p);
 if(cached&&cached.size===size&&cached.tx===tx&&cached.ty===ty)k.drawImage(cached.c,0,0,w,w);
 else{
  k.imageSmoothingQuality='high';k.drawImage(thumb,tx*sx,ty*sy,size*sx,size*sy,0,0,w,w);
  if(lazy&&(sx!==1||sy!==1)){
   const key=g.files[i];if(!lazy.has(key))lazy.set(key,[]);
   lazy.get(key).push({c,g,q,i,r:row,size,tx,ty,focus})
  }
 }
 const m=row?readAt(row,q):getM(q);
 if((focus||q.bad)&&diameter(g,m)&&$('bound').checked)stroke(k,m.poly,tx,ty,w/size,photoNote(g,row,i,m).col,1.6);
 if(!focus&&!q.bad){if(eligible(q)&&row)labelFrame(c,g,row,i,q,m,$('bound').checked);else scale(c,g)}
}
function draw(keep=false){
 const active=current();if(!active)return;
 const lazy=new Map(),rev=++tileRevision;
 const oldY=$('tableWrap').scrollTop,oldX=$('tableWrap').scrollLeft;
 const table=overview(),global=isGlobal(),n=$('amount').checkValidity()&&+$('amount').value||active.limit,tiles=new Set(table.map(x=>x.i+'/'+x.r.zone)),batch=groups.length>1;
 if(!batch)boardView=false;
 if(boardView)review=false;
 $('tabs').innerHTML='';show('tabs',batch);
 $('tabs').append(button('总排名 · '+table.length,()=>{boardView=true;all=false;review=false;zoneFilter='';draw()},boardView?'active':''));
 groups.forEach((g,i)=>{
  const el=button(g.name+' · '+g.full.length,()=>{gi=i;review=!g.full.length;all=false;zoneFilter='';boardView=false;draw()},!boardView&&i===gi?'active':'');
  el.title='合格 '+g.full.length+' 个，待复核 '+g.weak.length+' 个';$('tabs').append(el)
 });
 show('personalBox',!global&&!boardView);show('addTarget',!boardView);
 show('saveView',batch&&!boardView);show('switcher',!boardView);
 txt('fieldName',boardView?'全部视野 · 七日清晰度排名':active.name);
 txt('fieldInfo',boardView?groups.length+' 组原图　·　'+tiles.size+' 个局部区有合格目标　·　'+table.length+' 条合格轨迹':active.cal+'　'+Number(active.um.toFixed(6))+' µm/像素　·　'+active.px+' × '+active.px+' px　·　实际边长 '+(active.px*active.um).toFixed(1)+' µm');$('personal').value=active.limit;
 const tips=[],pending=pendingGrowth();
 {
  const scope=boardView?groups:[active],candidates=scope.flatMap(g=>g.candidates||[]),counts=f=>candidates.filter(r=>f(r.qc)).length;
  tips.push('完整候选 '+candidates.length+' 条，通过核查 '+counts(c=>c.pass)+' 条。'+(pending?'核查未完成。':'')+'下降 '+counts(c=>c.down.length)+'，持平 '+counts(c=>c.flat.length)+'，缺测 '+counts(c=>c.missing.length)+'，清晰度低 '+counts(c=>c.low.length)+'（原因可重叠）。');
  const dual=scope.flatMap(g=>auditRows(g)).reduce((n,r)=>n+r.qc.uncertain.length,0);
  if(dual)tips.push(dual+' 帧疑似双层边缘，原读数保留，核对前不自动入选。点击表内直径可查看和修订。');
  const disconnected=scope.filter(g=>g.graph.main.length<7);
  if(disconnected.length)tips.push('配准未连通全部时点，不能组成完整轨迹。'+disconnected.map(g=>g.name+' 缺 '+g.files.flatMap((_,i)=>g.graph.main.includes(i)?[]:['D'+(i+1)]).join('、')).join('，')+'。');
  const padded=scope.flatMap(g=>g.full).filter(r=>r.boxes.some(q=>q?.outside)).length;
  if(padded)tips.push('已启用透明补边。'+padded+' 条合格轨迹含补边，透明区域没有原图像素。');
  const extraCount=scope.reduce((n,g)=>n+(g.extras||[]).length,0);
  if(extraCount)tips.push('另有 '+extraCount+' 条仅供复核。裁窗越界、形态存疑或定位不完整的轨迹只保留可核对的时点，均不计入排名。');
  tips.push((candidates.length||extraCount?'“增长与对焦核查 CSV”分别标出完整候选与复核记录。':'该范围没有完整候选，可查“视野与时间 CSV”核对各视野。')+'严格筛选用于选图，不能代表全组生长。')
 }
 const visible=boardView?groups:[active];
 renderLedger(visible);
 const noTracks=visible.filter(g=>!g.full.length).map(g=>g.name);
 if(boardView&&noTracks.length)tips.push(noTracks.join('、')+' 未筛到合格球，点击对应视野可复核。');
 if(!boardView){
  tips.push(...active.warnings);
  const outside=active.files.map((_,i)=>i).filter(j=>!active.graph.main.includes(j));
  if(outside.length)tips.push('Day '+outside.map(j=>j+1).join('、')+' 无法与主要序列可靠配准。');
  if(active.px>Math.min(active.frames[0].w0,active.frames[0].h0)&&$('edge').value==='skip')tips.push('裁图边长超过原图短边。请减小边长或启用透明补边。');
  if(global&&batch)tips.push('勾选按全批名次确定。当前视野有 '+active.full.length+' 个合格球，自动入选数可能为 0。')
 }
 if(global&&table.length<n)tips.push('要求前 '+n+' 名，只有 '+table.length+' 个合格球，未用待复核项补足。');
 else if(!global&&visible.some(g=>g.full.length<g.limit))tips.push('部分视野合格数少于设定值，仅选实际合格数。');
 const times=timingNotice(visible);if(times)tips.push(times);
 const empty=boardView?!table.length:!active.full.length;
 const first=boardView?(groups.find(g=>g.candidates?.length)||groups.find(g=>g.weak.length)||active):active;
 show('reviewEntry',empty&&!pending&&!review);
 txt('reviewNow',first.weak.length?'查看待复核 · '+first.weak.length+' 条':'手动指定目标');
 txt('reviewGuide',(boardView?'进入 '+first.name+'。':'')+'可逐帧核对位置和轮廓。修订后仍须通过七次核查。');
 $('reviewNow').onclick=()=>{
  gi=groups.indexOf(first);boardView=false;review=true;zoneFilter='';all=false;draw();
  if(!first.weak.length)return openEditor(first,null,0);
  $('tableWrap').scrollIntoView({block:'start'})
 };
 txt('attention',tips.join('　'));show('attention',tips.length);
 const set=review?active.weak.map(r=>({r,g:active,i:gi})):table.filter(x=>boardView||x.g===active);
 const zones=$('zoneFilter');zones.replaceChildren(new Option('全部局部区',''));
 const lookup=new Map();
 for(const {r,i,g} of set)if(r.zone){
  const k=i+'/'+r.zone;
  if(!lookup.has(k))lookup.set(k,{i,r,g,count:0});
  lookup.get(k).count++
 }
 if(!lookup.has(zoneFilter))zoneFilter='';
 for(const [k,{r,g,count}] of lookup)zones.add(new Option((boardView?g.name+' · ':'')+r.zone+' · '+count+' 球',k));
 zones.value=zoneFilter;show('zoneFilter',!!lookup.size);
 const rows=set.filter(({g,r,i})=>zoneFilter?zoneFilter===i+'/'+r.zone:all||r.tr.checked||r.tr.custom||(boardView&&global?r.overall<=n:r.pos<=g.limit));
 for(let [id,yes,m] of [['complete',!review,active.full.length],['partial',review,active.weak.length]]){
  $(id).classList.toggle('active',yes);txt(id,(id==='complete'?'合格序列':'待复核')+'　'+m)
 }
 txt('thumbToggle',zoom?'预览直径图':'放大单个目标');txt('zoneToggle',showZone?'返回单球':'看局部视野');show('thumbToggle',!showZone);
 txt('showAll',all?'只看前排与已选':'显示其余候选');show('showAll',!zoneFilter&&(all||set.length>rows.length));
 $('head').innerHTML='<tr><th>'+(review?'待复核原因':'名次 · 排序分')+'</th>'+active.files.map((f,i)=>'<th><span class="day">Day '+(i+1)+'</span></th>').join('')+'</tr>';
 $('rows').innerHTML='';
 for(const {r,g,i:idx} of rows){
  const tr=document.createElement('tr'),t=r.tr,lead=document.createElement('td'),ready=r.complete&&!r.duplicate&&!pending;
  const title=boardView?pad(idx+1)+' '+g.name:g.name;
  lead.innerHTML='<div class="ranktitle"><label><input type="checkbox" '+(t.checked?'checked ':'')+(ready&&r.n?'':'disabled')+'><span class="id">'+(r.complete?'#'+pad(r.overall):t.uid)+'</span></label>　<span class="tag '+(r.complete?'':'warn')+'">'+(r.complete?marks(r.score)+' 分':r.n+' / 7 张')+'</span></div><div class="fieldid">'+esc(title)+' · '+t.uid+'</div><div class="minor">'+(r.zone||'区未确认')+(r.localRank?' 区内 #'+r.localRank+' · 组内 #'+r.pos:'')+'</div>'+stat('清晰',r.score)+stat('相似',t.similarity)+stat('局部',t.consistency||0)+stat('干净',r.clean)+(r.complete?'':'<div class="why">'+esc(r.why||'定位或裁图不完整')+'</div>');
  if(ready){
   const pic=button('七日拼图',()=>task('生成七日对照图',()=>rowPicture(g,r)),'sm stripBtn');
   pic.title='下载这一行的对照图，包含局部轮廓、直径和相对值';lead.append(pic)
  }
  lead.querySelector('input').onchange=e=>{
   pinSelection(g);t.checked=t.manualWanted=e.target.checked;summary()
  };
  tr.append(lead);
  const base=diameter(g,readAt(r,r.boxes[0]));
  const scores=dayScores(r),low=Math.min(...scores.filter(Number.isFinite));
  r.boxes.forEach((q,i)=>{
   const td=document.createElement('td'),p=t.points[i];
   let s=!q?(p&&p.status==='skip'?'已排除':'未匹配'):q.bad?'超出边界':p.status==='review'?'核对位置':(p.status==='manual'||p.confirmed)?'已确认':q.old?'含原标尺':q.outside?'透明补边':'';
   if(q?.outside&&!q.bad&&s!=='透明补边')s+=' · 补边';
   const tile=button('',()=>openEditor(g,r,i),'tile'+(!eligible(q)?' warn':'')+(!q?' missing':''));
   tile.title=g.files[i].name+' · '+(known(g.files[i]).date||'')+' · '+(p&&p.reason||s||'查看或修正');
   if(q){
    const c=cv(224);if(showZone)zoneTile(c,g,q,r,i);else renderTile(c,g,q,i,zoom,r,lazy);tile.append(c);
    if(s&&(zoom||!eligible(q)||q.outside)){const tag=document.createElement('span');tag.className='tag '+(s==='已确认'?'':'warn');tag.textContent=s;tile.append(tag)}
   }else tile.textContent=s;
   td.append(tile);
   const daily=document.createElement('div');daily.className='daily'+(scores[i]===low?' low':'');daily.textContent=(scores[i]===low?'最弱 ':'清晰 ')+marks(scores[i]);td.append(daily);
   const m=readAt(r,q),d=diameter(g,m),lbl=document.createElement('div');lbl.className='measureline';
   const hint=measurementWarning(g,r,i,m);
   if(hint){lbl.classList.add('caution');lbl.title=hint}
   lbl.innerHTML=d?'<b>'+(hint?'⚠ ':'')+d.toFixed(1)+'</b> µm　<span>'+(base?(100*d/base).toFixed(1)+'%':'无基线')+'</span>':m&&m.invalid?(m.method==='人工排除'?'不计直径':'请手描'):measureAt(r,q)?'待测量':'—';
   td.append(lbl);tr.append(td)
  });
  $('rows').append(tr)
 }
 refreshMissing(lazy,rev);
 show('emptyResult',!rows.length);txt('emptyResult',pending?'核查尚未完成，请点击“继续核查”。':review?'没有其他候选，可手动指定。':visible.some(g=>g.weak.length)?'暂无合格序列。点击“查看待复核”可核对原图。':'暂无合格序列。可手动指定目标。');
 txt('legend',(showZone?'圆环仅标位置，未纳入局部区的候选显示单球预览。':zoom?'当前为中心放大图。':'当前为直径图预览。')+'  # 为全批名次。橙色清晰分标明该球最弱时间点。⚠ 请核对轮廓。评分用于本批排序。');
 $('tableWrap').scrollTop=keep?oldY:0;$('tableWrap').scrollLeft=keep?oldX:0;
 summary()
}

function reselect(){
 for(const b of document.querySelectorAll('[data-n]'))b.classList.toggle('chosen',+b.dataset.n===+$('amount').value);
 if(!groups.length)return;
 try{
  let k=optNum('amount');for(const g of groups)g.limit=k;chooseN();zoneFilter=''
  all=false;draw();notice('')
 }catch(e){notice(e.message);summary()}
}
$('amount').onchange=reselect;
for(let el of document.querySelectorAll('[data-n]'))el.onclick=()=>{$('amount').value=el.dataset.n;reselect()};
$('personal').onchange=()=>{try{current().limit=optNum('personal');chooseN(current());all=false;draw();notice('')}catch(e){$('personal').value=current().limit;notice(e.message+' 已保留本组原设定 '+current().limit+' 名。')}};
for(let id of ['side','edge','fallback'])$(id).onchange=()=>{
 if(!groups.length){notice('');if(large&&scene)paintMap();return}
 try{
  setRanking();chooseCurrent();zoneFilter='';
  review=!boardView&&!current().full.length;
  draw();notice('');return recheckGrowth()
 }catch(e){
  if(groups[0].appliedSettings)for(const [key,v] of Object.entries(groups[0].appliedSettings))$(key).value=v;
  notice(e.message);summary()
 }
};
$('bound').onchange=$('ruler').onchange=()=>draw(true);
$('resetSelect').onclick=()=>{chooseN(boardView?null:current());zoneFilter='';all=false;draw()};
$('thumbToggle').onclick=()=>{zoom=!zoom;showZone=false;draw(true)};
$('showAll').onclick=()=>{all=!all;draw()};
$('partial').onclick=()=>{review=true;zoneFilter='';all=false;draw()};
$('complete').onclick=()=>{review=false;zoneFilter='';all=false;draw()};
$('measure').onclick=recheckGrowth;
$('how').onclick=()=>show('help');$('closeHelp').onclick=()=>show('help',false);
stage()
// Keep the tracking seed separate from the display crop. Moving a crop is
// not evidence for moving the tracked object or replacing a manual mask.
function editorSeed(q){
 const scale=edit.g.frames[edit.i].s;
 return [(q.p.x+.5)*scale,(q.p.y+.5)*scale]
}
function editHasChanges(){
 return !!(edit.stroke||edit.m!==(edit.origin?.p?.measure||null)||edit.moved&&edit.x!=null)
}
function approveReplacement(action,commit=false){
 const m=edit.m?.method;
 const saved=edit.raw?.measure?.method;
 const protectedName=v=>v==='手描轮廓'?'手描轮廓':v==='人工排除'?'“不计直径”标记':'';
 const label=protectedName(m)||(!edit.origin&&edit.x==null&&edit.raw?.status==='skip'?'“排除此帧”标记':'')||
   (commit&&(protectedName(saved)||(edit.raw?.status==='skip'?'“排除此帧”标记':'')||(editHasChanges()?'尚未保存的修订':'')));
 if(!label)return true;
 const id=(edit.r?.tr.uid||'新目标')+' · D'+(edit.i+1);
 return confirm(id+' 已有'+label+'。'+action+'将替换这项记录。'+
   (commit?'此操作立即生效。':'点击“确认本帧”后生效。')+'是否继续？取消可保留原记录。')
}
function canEditVisible(q){
 if(!q)return false;
 if(!q.bad)return true;
 return !!(edit.r?.auditOnly&&!edit.g.mosaic&&q.x>=0&&q.y>=0&&q.x<edit.src.width&&q.y<edit.src.height)
}
function boxEdit(){
 const {g,x,y,i,raw,origin}=edit;
 if(x==null)return null;
 // A refined display location is not a new tracking observation.
 if(origin&&!edit.moved){
  const q={...origin,p:{...raw,measure:edit.m}};
  if(raw.measure!==edit.m){const boxes=[];boxes[i]=q;centerCrop(g,{boxes},i)}
  return q
 }
 const f=g.frames[i],s=f.s;
 const u=x/s-.5,v=y/s-.5;
 const near=f.spots.filter(a=>Math.hypot(u-a.x,v-a.y)<a.r).sort((a,b)=>Math.hypot(u-a.x,v-a.y)-Math.hypot(u-b.x,v-b.y))[0];
 const moved=raw&&Math.hypot(u-raw.x,v-raw.y)>.5*raw.r;
 const p={...raw,x:u,y:v,status:'manual',r:(!moved&&raw&&raw.r)||(near&&near.r)||(raw&&raw.r)||11};
 return Tracker.region([f],{points:[p]},g.px,!g.mosaic&&$('edge').value==='pad')[0]
}
async function openEditor(g,r,i){
 const id=++runToken;
 try{
  assertCurrent([g]);const src=await load(g.files[i]);if(id!==runToken||working||!groups.includes(g)||r&&![...g.full,...g.weak].includes(r))return;
  const q=r&&r.boxes[i],raw=r&&r.tr.points[i];
  edit={g,r,i,src,origin:q,moved:!q,x:q?q.x:null,y:q?q.y:null,raw,m:q&&q.p.measure||null,paint:false,zoom:false,stroke:null};
  $('workspace').inert=true;show('editor');$('prev').disabled=i===0;$('next').disabled=i===6;
  show('skip',!!r&&!!raw&&raw.status!=='skip');show('revert',!!r);
  txt('editTitle',g.name+'　·　'+(r?r.tr.uid:'手动指定新目标')+'　/　Day '+(i+1)+(known(g.files[i]).date?'　'+known(g.files[i]).date.replace('T',' '):''));
  txt('confirmPoint',r?'确认本帧':'从这里追踪 7 天');
  const ref=r&&r.boxes.findIndex((a,j)=>eligible(a)&&j!==i);
  show('reference',!!r&&ref>=0);
  if(r&&ref>=0){
   $('ref').width=$('ref').height=168;renderTile($('ref'),g,r.boxes[ref],ref,true);
   txt('refText','Day '+(ref+1)+' 局部参考　·　'+g.files[ref].name+'。请检查周围结构与目标位置。')
  }
  drawEdit()
 }catch(e){toast(e.message)}
}
function updateEditMask(m,keepWindow=false){
 if(keepWindow&&!edit.moved){
  const q=boxEdit(),s=edit.g.frames[edit.i].s;
  m.anchor={dx:q.x-(q.p.x+.5)*s,dy:q.y-(q.p.y+.5)*s}
 }
 edit.m=m;
 const q=boxEdit();edit.x=q.x;edit.y=q.y;
 drawEdit()
}
async function measureEdit(){
 const q=boxEdit();if(!canEditVisible(q))return;
 const m=await measure(edit.src,q,edit.g,edit.i);
 if(!cancelled)updateEditMask(m)
}
function drawEdit(){
 const {g,i,src,m,paint,zoom:large}=edit,q=boxEdit(),f=$('field'),cut=$('cut');
 f.width=src.width;f.height=src.height;
 const k=ctx(f);k.drawImage(src,0,0);
 txt('editText',paint?'沿右侧目标外缘描一圈，松开后自动闭合。':'点击原图或裁图指定追踪点。方向键从黄色十字微调 1 px，按住 Shift 微调 5 px。绿色方框表示出图范围。');
 const seed=q?editorSeed(q):null,fmt=(x,y)=>x.toFixed(1)+' / '+y.toFixed(1);
 txt('coords',q?'追踪点 '+fmt(...seed)+'　裁图中心 '+fmt(q.x,q.y)+' px':'请在原图中点击目标中心');
 $('coords').title=g.files[i].name+(q?' · 初始半径 '+(q.p.r*g.frames[i].s).toFixed(2)+' px':'');
 const thickness=Math.max(2,src.width/530);
 if(q){
  k.save();k.fillStyle='rgba(8,27,31,.20)';k.beginPath();k.rect(0,0,f.width,f.height);k.rect(q.left,q.top,g.px,g.px);k.fill('evenodd');k.restore();
  k.lineWidth=thickness;k.strokeStyle=q.bad?'#ffc05c':'#3cf3cd';k.strokeRect(q.left,q.top,g.px,g.px);
  const [sx,sy]=seed,arm=thickness*4;
  k.save();k.strokeStyle='#ffdb59';k.lineWidth=thickness*.8;k.shadowColor='#1b2a28';k.shadowBlur=thickness;
  k.beginPath();k.moveTo(sx-arm,sy);k.lineTo(sx+arm,sy);k.moveTo(sx,sy-arm);k.lineTo(sx,sy+arm);k.stroke();k.restore();
  if(m&&m.poly)stroke(k,m.poly,0,0,1,measurementWarning(g,edit.r,i,m)?'#ffd573':'#20ebc5',thickness*.7)
 }
 const w=cut.width=cut.height=640,u=ctx(cut);u.fillStyle='#e5efeb';u.fillRect(0,0,w,w);
 if(q){
  const v=large?Math.min(g.px,Math.max(4.6*q.p.r*g.frames[i].s,100)):g.px,tx=large?q.x-v/2:q.left,ty=large?q.y-v/2:q.top;
  edit.crop={v,tx,ty};u.drawImage(src,tx,ty,v,v,0,0,w,w);
  if(m&&m.poly&&!paint){const a=photoNote(g,edit.r,i,m);if(a.d)stroke(u,m.poly,tx,ty,w/v,a.col,3.1)}
  if(!large&&!paint&&!q.bad){
   if(m)labelFrame(cut,g,edit.r,i,q,m,false);else scale(cut,g)
  }
  if(!m&&!paint){
   u.strokeStyle='#26f1c6';u.lineWidth=2;u.beginPath();u.arc(w/2,w/2,6,0,2*Math.PI);u.stroke()
  }
 }else{u.fillStyle='#667c74';u.font='26px sans-serif';u.textAlign='center';u.fillText('请在原始视野中点选目标',320,320)}
 txt('cutInfo',!q?'尚未定位':q.bad?(canEditVisible(q)?'仅复核 · 裁图越界':'超出边界'):q.outside?'透明补边 · '+g.px+' × '+g.px+' px':large?'局部放大':g.px+' × '+g.px+' px');
 const d=diameter(g,m);
 txt('segInfo',q&&q.bad&&!canEditVisible(q)?(g.mosaic?'当前窗口不足，请换用较小边长或重新选区。':'当前边长超出原图，请换用较小边长或透明补边。'):m?(d?d.toFixed(1)+' µm · ':'')+m.method+(m.circle?' · 圆周偏差 P90 '+m.circle.p90.toFixed(1)+' px · 最长异常弧 '+m.circle.arcDeg.toFixed(0)+'°':'')+'　'+measurementWarning(g,edit.r,i,m):q?'可点'+(usingOuter()?'重新拟合':'重新分割')+'，或沿目标轮廓手描。':'');
 txt('scaleEdit',large?'完整裁图':'放大核对');txt('paint',paint?'取消手描':'手描轮廓');cut.classList.toggle('paintmode',paint);
 for(const id of ['exportOne','paint','autoSeg','scaleEdit','skipSize','confirmPoint'])$(id).disabled=!canEditVisible(q)||paint&&id!=='paint';
 const locked=!edit.r?.complete||pendingGrowth()||edit.moved||m!==getM(edit.r.boxes[i]);
 if(locked)$('exportOne').disabled=true;
 $('exportOne').title=locked?'修订后请先保存并通过七日核查。':'';

}
function xy(el,e){
 const b=el.getBoundingClientRect(),s=Math.min(b.width/el.width,b.height/el.height);
 return [(e.clientX-b.left-(b.width-el.width*s)/2)/s,(e.clientY-b.top-(b.height-el.height*s)/2)/s]
}
function reposition(x,y){
 if(!edit||edit.paint)return;
 const {src}=edit;
 if(x<0||y<0||x>=src.width||y>=src.height)return;
 if(edit.moved&&x===edit.x&&y===edit.y)return;
 const o=edit.origin,start=o&&editorSeed(o);
 const moved=!o||Math.hypot(x-start[0],y-start[1])>1e-8;
 if(!moved&&!edit.moved)return;
 if(!approveReplacement('移动追踪点并重新测量'))return;
 edit.moved=moved;
 edit.x=edit.moved?x:o.x;edit.y=edit.moved?y:o.y;
 edit.m=edit.moved?null:o.p.measure||null;drawEdit()
}
function cutXY(e){
 const a=xy($('cut'),e),{v,tx,ty}=edit.crop;return [tx+v*a[0]/640,ty+v*a[1]/640]
}
$('field').onclick=e=>reposition(...xy($('field'),e));
$('cut').onpointerdown=e=>{
 if(!edit||edit.x==null)return;
 const a=cutXY(e);
 if(!edit.paint){reposition(...a);return}
 $('cut').setPointerCapture(e.pointerId);edit.stroke=[a]
};
$('cut').onpointermove=e=>{
 if(!edit||!edit.stroke)return;
 const p=cutXY(e),a=edit.stroke[edit.stroke.length-1],{v,tx,ty}=edit.crop;
 if(Math.hypot(p[0]-a[0],p[1]-a[1])<v/380)return;
 edit.stroke.push(p);stroke(ctx($('cut')),[a,p],tx,ty,640/v,'#ffd45c',3,true)
};
function inside(poly,x,y){
 let on=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])on=!on
 }
 return on
}
function countMask(poly){
 const ys=poly.map(p=>p[1]);let pixels=0;
 for(let y=Math.floor(Math.min(...ys))+.5;y<Math.max(...ys);y++){
  const xs=[];
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length];if((a[1]>y)!==(b[1]>y))xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))
  }
  xs.sort((a,b)=>a-b);for(let k=1;k<xs.length;k+=2)pixels+=Math.ceil(xs[k]-.5)-Math.ceil(xs[k-1]-.5)
 }
 return pixels
}
$('cut').onpointerup=e=>{
 if(!edit||!edit.stroke)return;
 const p=edit.stroke,{src,x,y}=edit;edit.stroke=null;
 const q=boxEdit();if(p.length<6||area(p)<10||!inside(p,x,y)||p.some(([u,v])=>u<=0||v<=0||u>=src.width||v>=src.height||u<=q.left||v<=q.top||u>=q.left+edit.g.px-1||v>=q.top+edit.g.px-1)){
  toast('轮廓需包住中心点，并完整落在原图和裁图内。请重新描一圈。');drawEdit();return
 }
 edit.paint=false;
 if(!approveReplacement('保存新手描轮廓')){drawEdit();return}
 updateEditMask({method:'手描轮廓',poly:p,pixels:countMask(p),warning:''},true)
};
$('cut').onpointercancel=()=>{if(edit){edit.stroke=null;drawEdit()}};
$('paint').onclick=()=>{edit.paint=!edit.paint;edit.stroke=null;drawEdit()};
$('scaleEdit').onclick=()=>{edit.zoom=!edit.zoom;drawEdit()};
$('skipSize').onclick=()=>edit.m?.method!=='人工排除'&&approveReplacement('改为不计直径')&&updateEditMask({method:'人工排除',poly:[],invalid:true,warning:'未计算直径'},true);
$('autoSeg').onclick=()=>approveReplacement(usingOuter()?'重新拟合':'重新分割')&&task(usingOuter()?'拟合当前外缘':'分割当前目标',measureEdit);
function canLeaveEdit(){
 if(!edit)return true;
 const dirty=editHasChanges();
 return !dirty||confirm('当前帧的修订还未保存。要放弃这次修订吗？选择“取消”可返回并确认本帧。')
}
function closeEdit(){show('editor',false);edit=null;runToken++;$('workspace').inert=working}
$('closeEdit').onclick=()=>{if(canLeaveEdit())closeEdit()};
$('prev').onclick=()=>canLeaveEdit()&&openEditor(edit.g,edit.r,edit.i-1);
$('next').onclick=()=>canLeaveEdit()&&openEditor(edit.g,edit.r,edit.i+1);
async function updateFocus(g,t){
 for(let i=0;i<t.points.length;i++){
  if(cancelled)return;
  const p=t.points[i];if(!p||p.optics)continue;
  const c=await load(g.files[i]);if(cancelled)return;
  const f=g.frames[i],rgba=ctx(c).getImageData(0,0,c.width,c.height).data,raw=new Uint8Array(c.width*c.height);
  for(let k=0,v=0;k<raw.length;k++,v+=4)raw[k]=(rgba[v]+2*rgba[v+1]+rgba[v+2]+2)>>2;
  p.rim=fitRim({...f,raw},p);p.optics=Tracker.nativeFocus({...f,raw},p)
 }
}
// A changed centre invalidates links touching it. Recompute the similarity of
// the corrected track from its actual fixed centres, without old search peaks.
function syncEvidence(t){
 const changed=t.points.map((p,i)=>{
  const a=t.initial[i];
  return p?(!a||p.status==='skip'||Math.hypot(p.x-a.x,p.y-a.y)>.001):!!a
 });
 t.changedCentre=changed.some(Boolean);
 t.points.forEach((p,i)=>{
  if(!p)return;
  const a=t.initial[i];
  for(const k of ['sim','fb']){
   if(changed[i]||changed[i-1]||changed[i+1]||!a||a[k]===undefined)delete p[k];
   else p[k]=a[k]
  }
 })
}
function finishEdit(t,action='确认本帧'){
 const g=edit.g;recordReview(g,t,edit.i,action,edit.raw);
 syncEvidence(t);delete t.recheck;delete t.maxBidirectionalError;
 Tracker.qualify(g.frames,t,g.graph.zones);
 if(!t.reason&&!Tracker.auditDirections(g.frames,g.graph,t)){t.reason='逐日双向定位不一致';t.recheck=true}
 if(g.mosaic){for(const f of groups)rerank(f,false);excludeOverlaps(groups)}else rerank(g,false);gradeRows(g.mosaic?groups:[g]);overview();
 const row=g.full.concat(g.weak).find(r=>r.tr===t);
 if(g.mosaic&&row.duplicate)toast('这条轨迹与其他视野重合，未重复纳入。');
 if(!row.complete||!boardView&&g!==current()){gi=groups.indexOf(g);boardView=false;zoneFilter=''}
 if(!edit.r&&g.manualSet)t.manualWanted=true;
 chooseCurrent();
 review=!row.complete;
 if(row.pos>g.limit||row.overall>optNum('amount'))all=true;
 closeEdit();draw(true);
 if(pendingGrowth())setTimeout(()=>{if(!working&&!edit)recheckGrowth()},0)
}
function rememberAuto(){
 const {g,r,i,raw}=edit,t=r.tr,a=t.initial[i],m=raw?.measure;
 if(a&&m&&(m.method.startsWith('StarDist')||m.method==='独立外缘拟合')&&raw.status===a.status&&a.x===raw.x&&a.y===raw.y&&a.r===raw.r){
  (t.autoMasks??=[])[i]={m,px:g.px,um:g.um,algorithm:measurementKey()}
 }
}
$('revert').onclick=()=>{
 if(!approveReplacement('还原自动位置和测量',true))return;
 const {g,r,i,src}=edit,t=r.tr,b=t.initial[i];rememberAuto();
 const p=b?{...b}:null,stored=t.autoMasks?.[i];
 if(p){
  const q=Tracker.region([g.frames[i]],{points:[p]},g.px,!g.mosaic&&$('edge').value==='pad')[0];
  if(eligible(q)||(onSource(q)&&canEditVisible(q))){
   if(stored&&stored.px===g.px&&stored.um===g.um&&stored.algorithm===measurementKey())p.measure=stored.m?.reviewAccepted?{...stored.m,reviewAccepted:false}:stored.m;
   else return task('还原自动位置',async()=>{
    p.measure=await measure(src,q,g,i);if(cancelled)return;
    t.points[i]=p;finishEdit(t,'还原自动位置')
   })
  }
 }
 t.points[i]=p;finishEdit(t,'还原自动位置')
};
$('skip').onclick=()=>{if(!approveReplacement('排除此帧',true))return;const t=edit.r.tr;if(!t.points[edit.i])return closeEdit();rememberAuto();t.points[edit.i]={...t.points[edit.i],status:'skip'};finishEdit(t,'排除此帧')};
$('confirmPoint').onclick=()=>task('保存目标位置',async()=>{
 const {g,r,i}=edit;
 if(cancelled)return;
 let q=boxEdit();if(!canEditVisible(q))return;
 if(!edit.m){
  await measureEdit();if(cancelled)return;q=boxEdit();
  if(edit.m?.needsReview&&!edit.m.reviewAccepted){toast('有双层边缘，请核对新轮廓后再次确认。');return}
 }
 if(edit.m?.needsReview&&!edit.m.reviewAccepted){
  if(!confirm('该帧疑似有两层边缘。请先放大查看。确定已核对整圈且当前轮廓是目标边界吗？选择“取消”可返回，手描或排除该帧。'))return;
  edit.m={...edit.m,reviewAccepted:true};
 }
 // Do not mutate a ranked track or consume a manual ID until every read succeeds.
 const t=r?{...r.tr,points:r.tr.points.map(p=>p&&{...p})}:Tracker.manual(g.frames,g.graph,i,q.x,q.y,q.p.r);
 const before=t.points[i],moved=!before||!Number.isFinite(before.x)||Math.hypot(before.x-q.p.x,before.y-q.p.y)>.001;
 const status=!edit.moved&&before&&before.status!=='review'?before.status:'manual';
 t.points[i]={...before,...q.p,status,confirmed:true,measure:edit.m,reason:'人工确认'};
 if(moved){
  const f=g.frames[i],point=t.points[i];
  delete point.optics;delete point.rim;
  const near=f.spots.filter(v=>Math.hypot(v.x-point.x,v.y-point.y)<v.r).sort((a,b)=>Math.hypot(a.x-point.x,a.y-point.y)-Math.hypot(b.x-point.x,b.y-point.y))[0];
  point.near=!!near;point.clean=near?.clean??0
 }
 await updateFocus(g,t);if(cancelled)return;
 if(r){
  rememberAuto();r.tr.points=t.points
 }else{
  t.uid='M'+pad(++g.custom);
  t.initial=t.points.map((p,j)=>j===i?{...before,optics:p.optics,rim:p.rim}:p&&{...p});
  g.pool.push(t)
 }
 finishEdit(r?r.tr:t);toast('已保存 '+t.uid+' · Day '+(i+1)+(pendingGrowth()?'，待完成七次核查。':'，已更新筛选结果。'))
});
$('addTarget').onclick=()=>openEditor(current(),null,0);
window.addEventListener('keydown',e=>{
 if(working)return;
 if(e.key==='Escape'){if(!$('help').hidden)show('help',false);else if(edit&&canLeaveEdit())closeEdit();return}
 if(!$('help').hidden)return;
 const moves={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
 if(edit&&edit.x!=null&&moves[e.key]&&!edit.paint){
  e.preventDefault();const [x,y]=moves[e.key],step=e.shiftKey?5:1;
  const [sx,sy]=edit.moved?[edit.x,edit.y]:editorSeed(edit.origin);
  reposition(sx+x*step,sy+y*step)
 }
});
function download(blob,name){
 if(working&&cancelled)throw Error('已取消');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000)
}
function png(c){return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('图像编码失败，请缩小批次。')),'image/png'))}
$('exportOne').onclick=()=>task('导出单张直径图',async()=>{
 let q=boxEdit();if(!q||q.bad)return;
 const {g,r,i,src}=edit;
 if(!r||edit.moved||edit.m!==getM(r.boxes[i])||edit.paint)throw Error('请先保存本帧并完成七次核查。');
 verifySelection([g],r);
 const c=mkCanvas(src,q,g.px);
 labelFrame(c,g,r,i,q,edit.m);
 download(await png(c),pad(groups.indexOf(g)+1)+'_'+safe(g.name)+'_'+(r?r.tr.uid:'ROI')+'_Day'+(i+1)+'_直径.png');
 toast('已导出核查通过的单张直径图。')
});
function safe(s){return String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,55).replace(/[. ]+$/g,'')}
function csv(rows){return '\ufeff'+rows.map(row=>row.map(v=>{
 let s=v==null?'':String(v);
 if(typeof v==='string'&&/^[\s]*[=+@-]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"'
}).join(',')).join('\r\n')}
function cause(q){
 if(!q)return '无可靠对应或已排除';
 if(q.bad)return '边界不足';
 if(!eligible(q))return '匹配待复核';
 return [(q.p.status==='manual'||q.p.confirmed)?'人工确认':'',q.outside?'透明补边':'',q.old?'含原图标尺':'',getM(q)?'':'未测量'].filter(Boolean).join('，')
}
function frameNote(g,r,i){
 const q=r.boxes[i];
 return [cause(q),measurementWarning(g,r,i,getM(q))].filter(Boolean).join('，')
}
function tabulate(gs){
 const result=[];
 for(let g of gs)for(let r of selected(g)){
  const a=r.boxes;
  const diameters=a.map(q=>diameter(g,getM(q)));
  const notes=a.map((q,i)=>frameNote(g,r,i));
  result.push({group:pad(groups.indexOf(g)+1)+' '+g.name,id:r.tr.uid,rank:r.complete?r.pos:null,sort:r.overall??Infinity,score:r.score*100,diameters,notes,methods:a.map(q=>getM(q)?getM(q).method:'')})
 }
 return result
}
// Context maps are rendered after selection. They never feed registration, scores or masks.
async function exportZones(z,g,group){
 const chosen=selected(g).sort((a,b)=>a.overall-b.overall||a.pos-b.pos);
 if(!chosen.length)return;
 const dir=group+'/局部视野/',zones=g.graph.zones||[],dim=360,step=372,W=2616;
 const ink='#0b3738',muted='#436763',page='#f1f6f5',rule='#cfe1dd',accent='#0d7164';
 const colors=['#5ff2cf','#ffce6b','#a7ceff','#ffafdc','#ddff7f','#acacff','#ffad8a'];
 const num=n=>Number.isFinite(n)?(n*100).toFixed(1):'—';
 const rank=r=>'#'+(r.overall||r.pos)+'  '+r.tr.uid;
 const title=group.split('_')[0]+'   '+g.name;
 const chunk=(arr,n)=>Array.from({length:Math.ceil(arr.length/n)},(_,i)=>arr.slice(i*n,(i+1)*n));
 // Rotate each image and its markers back into the Day 1 coordinate system.
 const offset=(q,o)=>{
  const angle=o.angle||0,c=Math.cos(angle),s=Math.sin(angle),x=q.x-o.x,y=q.y-o.y;
  return [x*c+y*s,y*c-x*s]
 };
 const tiles=zones.map(zone=>{
  const rows=chosen.filter(r=>r.zone===zone.id);
  if(!rows.length||!(zone.side>0))return null;
  // Keep the seven local crops at the same physical scale; if necessary,
  // include a context margin outside the matching square, shown dashed.
  let side=Math.max(zone.side,113/g.um);
  for(let i=0;i<7;i++){
   const o=zone.points[i];if(!o)continue;
   for(const r of rows){
    const q=r.boxes[i];if(!q)continue;
    const buffer=Math.max(zone.side*.055,Math.min(zone.side*.28,(q.p?.r||0)*g.frames[i].s*1.25));
    const [dx,dy]=offset(q,o);
    side=Math.max(side,2*(Math.max(Math.abs(dx),Math.abs(dy))+buffer))
   }
  }
  if(side>zone.side)side=Math.ceil(side);
  return {zone,rows,side,source:[],parts:chunk(rows,6)}
 }).filter(Boolean);
 const drawRect=(k,x,y,w,h,fill)=>{k.fillStyle=fill;k.fillRect(x,y,w,h)};
 function ruler(k,x,y,available,ratio,h){
  // Separate white band keeps the scale bar off both annotations and source pixels.
  const chosenUm=+$('ruler').value;
  if(!chosenUm)return;
  const width=available-h*4.8,um=[chosenUm,500,200,100,50,20,10,5,2,1,.5,.2,.1].find(v=>v<=chosenUm&&v/g.um*ratio<=width);
  if(!um)return;
  const len=um/g.um*ratio;
  drawRect(k,x-h*4.6-len,y-2,len,4,ink);
  paintText(k,um+' µm',x-h*4.2,y,h,ink,600,'left',h*4.2)
 }
 function markers(k,items,w,h,sz){
  // Minimise callout overlap, especially over a second target or frame boundary.
  k.save();k.beginPath();k.rect(0,0,w,h);k.clip();k.font='700 '+sz+'px '+picFont;
  const done=[],cl=(a,l,u)=>Math.min(u,Math.max(l,a));
  for(let item of items){
   const {x,y,t,r,c}=item,bw=Math.ceil(k.measureText(t).width)+14,bh=sz+10;
   let best=null;
   for(const more of [0,sz*1.8,sz*3.6,sz*5.4])for(let i=0;i<16;i++){
    const a=(i-4)*Math.PI/8,dx=Math.cos(a),dy=Math.sin(a),d=r+more+5;
    const cx=cl(x+dx*(d+bw/2),bw/2+3,w-bw/2-3),cy=cl(y+dy*(d+bh/2),bh/2+3,h-bh/2-3);
    const X=cx-bw/2,Y=cy-bh/2;
    let cost=.5*Math.hypot(cx-x,cy-y)+more*.3;
    for(const b of items){
     const dd=Math.hypot(cl(b.x,X,X+bw)-b.x,cl(b.y,Y,Y+bh)-b.y);
     cost+=Math.max(0,b.r+2-dd)*12+Math.max(0,sz*.65-dd)*1200
    }
    for(const b of done){
     const u=(b.width+bw)/2-Math.abs(cx-b.cx)+2,v=(bh+b.height)/2-Math.abs(cy-b.cy)+2;
     if(u>0&&v>0)cost+=5000+u*v
    }
    if(!best||cost<best.cost)best={cost,cx,cy,X,Y,width:bw,height:bh,x,y,t,c}
   }
   done.push(best)
  }
  k.lineJoin='round';k.lineCap='round';
  for(const b of done){
   const dx=b.cx-b.x,dy=b.cy-b.y,dd=Math.hypot(dx,dy)||1;
   k.beginPath();k.moveTo(b.x+dx*sz*.5/dd,b.y+dy*sz*.5/dd);k.lineTo(b.cx,b.cy);
   k.moveTo(b.x+sz*.5,b.y);k.arc(b.x,b.y,sz*.5,0,Math.PI*2);
   k.strokeStyle='#08272eeb';k.lineWidth=4;k.stroke();k.strokeStyle=b.c;k.lineWidth=2;k.stroke()
  }
  for(const b of done){
   k.beginPath();k.roundRect(b.X,b.Y,b.width,b.height,5);k.fillStyle='#082a2ef2';k.fill();
   paintText(k,b.t,b.cx,b.cy+1,sz,b.c,700,'center',b.width-7)
  }
  k.restore()
 }
 function fieldOverview(){
  const f=g.frames[0],s=Math.min(1460/f.w0,1170/f.h0),w=Math.round(f.w0*s),h=Math.round(f.h0*s);
  const width=Math.max(w+48,1180),x=(width-w)/2,cols=4,offset=128+h;
  const c=cv(width,offset+46+Math.ceil(chosen.length/cols)*36+26),k=ctx(c);
  drawRect(k,0,0,c.width,c.height,'white');
  paintText(k,title+'    /    Day 1  视野定位',24,37,31,ink,700,'left',width-500);
  paintText(k,tiles.length+' 个局部区    ·    '+chosen.length+' 个入选目标',width-24,37,23,muted,600,'right',462);
  drawRect(k,24,67,width-48,2,rule);
  paintText(k,'虚线为局部匹配区，空心圆仅标中心。# 表示全局名次。',24,93,20,muted,500,'left',width-560);
  ruler(k,width-24,93,480,s,20);
  k.save();k.translate(x,116);k.beginPath();k.rect(0,0,w,h);k.clip();
  k.imageSmoothingQuality='high';k.drawImage(g.thumb[0],0,0,w,h);
  for(let j=0;j<tiles.length;j++){
   const {zone}=tiles[j],o=zone.points[0];if(!o)continue;
   const col=colors[j%colors.length],d=zone.side*s,xx=o.x*s-d/2,yy=o.y*s-d/2;
   k.setLineDash([13,7]);k.lineWidth=4;k.strokeStyle='#10363ee0';k.strokeRect(xx,yy,d,d);
   k.lineWidth=2;k.strokeStyle=col;k.strokeRect(xx,yy,d,d);k.setLineDash([]);
   const tx=Math.max(0,Math.min(w-63,xx)),ty=Math.max(0,Math.min(h-29,yy));
   drawRect(k,tx,ty,63,29,'#112f36ed');paintText(k,zone.id,tx+31,ty+15,18,col,700,'center',60)
  }
  const targetColors=r=>colors[Math.max(0,tiles.findIndex(a=>a.zone.id===r.zone))%colors.length];
  markers(k,chosen.filter(r=>r.boxes[0]).map(r=>{
   const q=r.boxes[0];return {x:q.x*s,y:q.y*s,t:rank(r),c:targetColors(r),r:clamp((q.p?.r||0)*f.s*s,13,76)}
  }),w,h,16);
  k.restore();
  drawRect(k,24,offset,width-48,35,page);
  paintText(k,'全局名次与目标编号      /      所属局部区      /      七日清晰度',34,offset+18,19,muted,600);
  chosen.forEach((r,i)=>{
   const dx=30+(i%cols)*(width-48)/cols,dy=offset+59+36*Math.floor(i/cols);
   drawRect(k,dx,dy-9,8,18,targetColors(r));
   paintText(k,rank(r)+'   /   '+(r.zone||'—')+'   /   '+num(r.tr.sharpness),dx+17,dy,19,ink,600,'left',(width-48)/cols-29)
  });
  return c
 }
 const first=fieldOverview();await z.add(dir+'Day1_视野定位.png',await png(first));first.width=1;
 if(!tiles.length)return;
 // Decode each full image once per field. Keep just local tiles until they are assembled.
 const compact=tiles.length>9;
 for(let i=0;i<7;i++){
  if(cancelled)throw Error('已取消');
  const src=await load(g.files[i]);
  for(const a of tiles){
   const o=a.zone.points[i];if(!o)continue;
   const c=cv(dim),k=ctx(c);drawRect(k,0,0,dim,dim,'#d5e1df');
   k.imageSmoothingQuality='high';k.translate(dim/2,dim/2);k.scale(dim/a.side,dim/a.side);
   k.rotate(-(o.angle||0));k.drawImage(src,-o.x,-o.y);
   if(compact){a.source[i]=await png(c);c.width=1}else a.source[i]=c
  }
 }
 for(const a of tiles){
  const {zone,side,source,parts}=a;
  const extended=side>zone.side+.001,ratio=dim/side;
  for(let pageNo=0;pageNo<parts.length;pageNo++){
   if(cancelled)throw Error('已取消');
   const rows=parts[pageNo],part=parts.length>1?'    ·    '+(pageNo+1)+' / '+parts.length:'';
   const c=cv(W,dim+232+Math.ceil(rows.length/3)*52),k=ctx(c);
   drawRect(k,0,0,W,c.height,'white');
   paintText(k,title+'    /    局部区 '+zone.id+part,16,37,31,ink,700,'left',1250);
   paintText(k,'局部一致分 '+num(zone.consistency)+'     ·     匹配区边长 '+(zone.side*g.um).toFixed(1)+' µm     ·     入选 '+a.rows.length+' 个目标',W-16,37,24,muted,600,'right',1290);
   drawRect(k,12,70,W-24,2,rule);
   for(let i=0;i<7;i++){
    const x=12+i*step,o=zone.points[i];
    paintText(k,'Day '+(i+1),x+2,104,25,ink,700);
    ruler(k,x+dim-2,104,252,ratio,19);
    if(!o||!source[i]){
     drawRect(k,x,132,dim,dim,page);paintText(k,'未能定位',x+dim/2,132+dim/2,20,muted,500,'center');continue
    }
    const im=compact?await createImageBitmap(source[i]):source[i];
    k.save();k.translate(x,132);k.drawImage(im,0,0);
    if(compact)im.close();
    if(extended){
     const d=zone.side*ratio,l=(dim-d)/2;
     k.setLineDash([8,5]);k.strokeStyle='#0a3f43';k.lineWidth=3;k.strokeRect(l,l,d,d);k.strokeStyle='#d8fff1';k.lineWidth=1.5;k.strokeRect(l,l,d,d);k.setLineDash([])
    }
    markers(k,rows.filter(r=>r.boxes[i]).map(r=>{
     const q=r.boxes[i],[dx,dy]=offset(q,o);return {x:dim/2+dx*ratio,y:dim/2+dy*ratio,t:rank(r),r:clamp((q.p?.r||0)*g.frames[i].s*ratio,12,88),c:colors[a.rows.indexOf(r)%colors.length]}
    }),dim,dim,15);
    k.restore()
   }
   drawRect(k,12,dim+150,W-24,2,rule);
   paintText(k,'空心圆仅标示追踪中心，# 表示全局名次。'+(extended?' 虚线为局部匹配区，外侧保留周边图像。':'')+' 七张图按 Day 1 方向对齐，倍率相同。灰绿色补边处无原始图像。',16,dim+184,21,muted,500,'left',2120);
   paintText(k,'显示边长 '+(side*g.um).toFixed(1)+' µm',W-16,dim+184,21,muted,500,'right',420);
   rows.forEach((r,j)=>{
    const x=12+(j%3)*868,y=dim+236+52*Math.floor(j/3);
    drawRect(k,x,y-21,852,42,page);drawRect(k,x,y-21,10,42,colors[a.rows.indexOf(r)%colors.length]);
    paintText(k,rank(r),x+28,y,23,ink,700,'left',166);
    paintText(k,'区内第 '+(r.localRank||'—')+' 名',x+206,y,21,muted,500,'left',177);
    paintText(k,'清晰 '+num(r.tr.sharpness)+'     相似 '+num(r.tr.similarity)+'     区内 #'+r.localRank,x+390,y,22,accent,600,'left',444)
   });
   const suffix=parts.length===1?'':'_'+pad(pageNo+1);
   await z.add(dir+safe(zone.id)+'_七日对照'+suffix+'.png',await png(c));c.width=1
  }
  if(!compact)for(const im of source)if(im)im.width=1;
  source.length=0
 }
}

async function exportJob(gs,onlyBook=false){
 verifySelection(gs);
 if(!gs.some(g=>selected(g).length))throw Error('请先选择目标。');
 overview();
 const results=tabulate(gs);

 const journal=!onlyBook&&$('publication').checked;
 const audit=[['视野编号','视野','目标','Day','源文件','局部左_px','局部上_px','原图中心X_px','原图中心Y_px','原图裁剪左_px','原图裁剪上_px','边长_px','原图标定_um_per_px','定位依据','修正X_px','修正Y_px','原位深裁图','是否透明补边']];
 const z=onlyBook?null:new LocalZip(),records=[['视野编号','视野','目标ID','完整序列','组内名次','排序分','Day','图像文件','原采集时间','相似分','清晰分','干净分','状态','中心X_px','中心Y_px','裁图左_px','裁图上_px','边长_px','标定_um_per_px','标定来源','实际边长_um','新增标尺_um',...(usingOuter()?['测量方法','手描像素数','直径_um']:['分割方法','掩膜像素数','等效直径_um']),'Day1相对值_%','净变化_%',...(usingOuter()?fitColumns():['分割实例分数']),'反向误差_px','复核备注','直径图片','图上文字','总名次','局部区','区内名次','局部一致分','当日清晰分','筛查备注']],polys=[],info=[],targets=[];
 let done=0;
 for(const g of gs){
  const index=groups.indexOf(g)+1,group=pad(index)+'_'+safe(g.name);
  info.push({group,calibration:g.cal,um:g.um,px:g.px,inputs:g.files.map(f=>({name:f.name,...known(f)})),links:g.graph.links,zones:g.graph.zones,counts:{full:g.full.length,review:g.weak.length,limit:g.limit},selected:selected(g).map(r=>r.tr.uid)});
  for(const r of selected(g)){
   const dest=group+'/'+pad(r.pos)+'_'+r.tr.uid,res=results[done++];
   res.photos=Array(7).fill(null);
   targets.push({g,r,index,group,dest,res,parts:Array(7).fill(null)})
  }
 }
 let written=0,total=targets.reduce((v,a)=>v+a.r.n,0);
 // Hold at most 6 montage canvases simultaneously for large batches.
 for(const g of gs){
  const items=targets.filter(a=>a.g===g);if(!items.length)continue;
  const montage=!onlyBook&&$('sheet').checked,step=journal||montage?clamp(Math.floor(5400000/g.px**2),1,5):Math.max(1,items.length);
  for(let b=0;b<items.length;b+=step){
   const list=items.slice(b,b+step);
   if(montage)for(const u of list)u.mont=contact(g,u.r);
   for(let i=0;i<7;i++){
    const src=await load(g.files[i]),file=g.files[i];
    for(const {r,index,dest,res,mont,parts} of list){
     const q=r.boxes[i],m=getM(q),d=res.diameters[i],base=res.diameters[0],t=r.tr;
     const reason=res.notes[i],name='Day'+(i+1)+'.png',pic=dest+'/直径标注/'+name;
     const title=photoNote(g,r,i,m).text;
     if(!onlyBook)records.push([index,g.name,t.uid,'是',r.pos,marks(r.score),i+1,file.name,known(file).date,marks(t.similarity),marks(t.sharpness),marks(r.clean),'已裁图',q&&q.x,q&&q.y,q&&q.left,q&&q.top,g.px,g.um,g.cal,g.px*g.um,+$('ruler').value,m&&m.method,m&&m.pixels,d,d&&base?100*d/base:null,d&&base?100*(d/base-1):null,...(usingOuter()?fitValues(m,file):[m&&m.prob]),q&&q.p.fb,reason,title?pic:'',title,r.overall,r.zone,r.localRank,marks(r.consistency),marks(q?.p?.optics?.clarity),r.why]);
     written++;progress(onlyBook?'正在嵌入直径图':'导出原始裁图与直径图',g.name+'　·　'+written+' / '+total,.96*written/total);
     if(written%5===0)await delay(1);
     const c=mkCanvas(src,q,g.px);
     if(mont)fillContact(mont,g,r,i,c,q,m);
     let plain;
     if(!onlyBook){
      const o=file.rect||{x:0,y:0},a=originalXY(file,q),native=journal?await rawTiff(z,dest,i,file,g,q):'未勾选';
      audit.push([index,g.name,t.uid,i+1,file.name,o.x,o.y,a.x,a.y,a.left,a.top,g.px,g.um,q.align?.method,q.align?.dx,q.align?.dy,native,q.outside?'是':'否']);
      plain=journal||$('plain').checked||!+$('ruler').value?await png(c):null;
      if($('plain').checked&&+$('ruler').value)await z.add(dest+'/原始裁图/'+name,plain);
      if(journal)parts[i]=await embedPNG(plain)
     }
     scale(c,g);
     if(!onlyBook){
      if(+$('ruler').value)await z.add(dest+'/标尺图/'+name,await png(c));
      else await z.add(dest+'/原始裁图/'+name,plain)
     }
     if(journal){
      const layer=cv(g.px);ctx(layer).drawImage(c,0,0);drawBox(ctx(layer),g,q,i,m);
      await z.add(dest+'/标尺与识别框/'+name,await png(layer));layer.width=1
     }
     if(!onlyBook&&m&&m.poly&&m.poly.length){
      let measuredMask;
      if(m.overlapPixels>0){
       if(!m.maskRLE)throw Error('缺少重叠区的实测掩膜，请重新分割。');
       const xy=originalXY(file,q);
       const relative=(runs,total)=>{
        let nPixels=0;
        const out=runs.map(([y,x,n])=>{
         y-=q.top;x-=q.left;
         if(!Number.isInteger(y)||!Number.isInteger(x)||!Number.isInteger(n)||n<1||x<0||x+n>g.px||y<0||y>=g.px)
          throw Error('计量掩膜超出裁图，请核查边界。');
         nPixels+=n;return [y,x,n]
        });
        if(nPixels!==total)throw Error('实测掩膜与计数不一致，已停止导出。');
        return out
       };
       measuredMask={
        coordinateSystem:'裁图左上角像素为 (0,0)。水平游程为 [行 y, 起列 x, 像素数 n]，含 x 至 x+n-1。加 originalOriginXY 得原图像素索引。',
        originalOriginXY:[xy.left,xy.top],sizePx:[g.px,g.px],png:dest+'/实际计量掩膜/'+name,
        legend:'白色及 included 为计入像素。excluded 已归邻球。轮廓核对图中青色填充为计入区域，红色为扣除区域，外线与多边形坐标保留原预测。',
        included:relative(m.maskRLE.included,m.pixels),excluded:relative(m.maskRLE.excluded,m.overlapPixels)
       };
       const mask=cv(g.px),pen=ctx(mask);
       pen.fillStyle='#000';pen.fillRect(0,0,g.px,g.px);pen.fillStyle='#fff';
       for(const [y,x,n] of measuredMask.included)pen.fillRect(x,y,n,1);
       await z.add(measuredMask.png,await png(mask));mask.width=1
      }
      polys.push({group:index,id:t.uid,day:i+1,method:m.method,diameter_um:d,umPerPx:g.um,measuredMask,reviewAccepted:!!m.reviewAccepted,ambiguity:m.ambiguity,analysisWindow:m.analysisWindow,
       ...(m.circle?{circle:{x:m.circle.x,y:m.circle.y,r:m.circle.r,support:m.circle.support,contrast:m.circle.contrast,coverage:m.circle.coverage,p90:m.circle.p90,arcDeg:m.circle.arcDeg,shapeFlag:m.circle.shapeFlag,
        originalXY:[m.circle.x+(file.rect?.x||0),m.circle.y+(file.rect?.y||0)],cropXY:[m.circle.x-q.left,m.circle.y-q.top]}}:
        {pixels:m.pixels,overlapPixels:m.overlapPixels,prob:m.prob,window:m.roi,offset:m.offset}),warning:measurementWarning(g,r,i,m),originalXY:m.poly.map(([x,y])=>[x+(file.rect?.x||0),y+(file.rect?.y||0)]),sourceXY:m.poly,cropXY:m.poly.map(([x,y])=>[x-q.left,y-q.top])});
      const check=cv(g.px);ctx(check).drawImage(c,0,0);
      stroke(ctx(check),m.poly,q.left,q.top,1,photoNote(g,r,i,m).caution?'#ffbf39':'#13eebd',Math.max(1.35,g.px*.0027));
      if(measuredMask){
       const pen=ctx(check);
       pen.fillStyle='rgba(0,236,208,.38)';
       for(const [y,x,n] of measuredMask.included)pen.fillRect(x,y,n,1);
       pen.fillStyle='rgba(255,46,70,.87)';
       for(const [y,x,n] of measuredMask.excluded)pen.fillRect(x,y,n,1)
      }
      await z.add(dest+'/轮廓核对/'+name,await png(check));check.width=1
     }
     const annotation=labelFrame(c,g,r,i,q,m,true,false);
     if(annotation.text!==title||annotation.d!==d)throw Error('图表读数不一致，已停止导出。');
     if(!onlyBook)await z.add(pic,await png(c));
     res.photos[i]=await pictureJpeg(c);c.width=1
    }
   }
   if(journal)for(const u of list){await z.add(u.dest+'/七日对照.svg',contactVector(g,u.r,u.parts));u.parts=null}
   if(montage)for(const u of list){await z.add(u.dest+'/七日对照.png',await png(u.mont));u.mont.width=1;u.mont=null}
  }
  if(!onlyBook&&$('zexport').checked){progress('绘制局部视野',g.name,.96*written/total);await exportZones(z,g,items[0].group)}
 }
 progress('创建图文工作簿',written+' 张图 · '+results.length+' 个目标',.97);await delay(10);
 const book=await makeBook(results.sort((a,b)=>a.sort-b.sort),leaderboard(gs));
 progress('完成图文工作簿',written+' 张图',.99);
 if(onlyBook){download(book,'微序3.8_单球七日图文.xlsx');return}
 await z.add('视野与时间.csv',inputAuditCSV(gs));
 await z.add('全轨迹逐帧.csv',allPointsCSV(gs));
 await z.add('人工操作日志.csv',reviewHistoryCSV(gs));
 await z.add('原图定位与居中记录.csv',csv(audit));
 if(plan){
  await z.add('拼接大图/共同视野.json',JSON.stringify({...plan,frames:gs.map(g=>({...plan.frames[groups.indexOf(g)],field:g.name,fieldIndex:groups.indexOf(g)+1})),scope:gs.map(g=>g.name),units:'px',inputs:scene.map(s=>({name:s.file.name,width:s.w,height:s.h}))},null,2));
  for(let i=0;i<7;i++){const m=paintMap(i,true,gs);await z.add('拼接大图/定位_Day'+(i+1)+'.png',await png(m));m.width=1}
 }
 if(journal&&audit.slice(1).some(x=>!/^\d+ bit TIFF$/.test(x[16])))notice('部分输入没有原位深 TIFF。请查看 ZIP 中的“原图定位与居中记录”，并保留拍摄源文件。');
 await z.add('增长与对焦核查.csv',screeningCSV(gs));await z.add('全部候选排名.csv',csvBoard(gs));await z.add('单球七日生长.xlsx',book);await z.add('裁图与测量记录.csv',csv(records));
 await z.add('轮廓坐标.json',JSON.stringify(polys));
 await z.add('追踪参数.json',JSON.stringify({version:'微序 3.8 · '+algorithmLabel(),algorithm:algorithmLabel(),windowRule:'max(ceil(1000/umPerPx),ceil(3.6*trackingRadiusPx+8)), capped at source short side and 6000 px',doubleRim:'manual review required before selection',growthFilter:'D1<D2<D3<D4<D5<D6<D7',focusFloor:'max(0.23,0.6*median)',selectionScope:$('scope').value,topN:+$('amount').value,manualDiameter_um:'2 * umPerPx * sqrt(pixels / pi)',referenceRim:{rays:192,role:'QA only'},
  ...(usingOuter()?{diameter_um:'2 * circle.r * umPerPx',outerFit:{rays:128,radiusRangeR0:[0.75,1.28],stepPx:0.25,gaussianSigmaPx:1.3,contrastOffsetPx:1.25,loss:'soft_l1',fScalePx:2,displayVertices:128,seed:'tracker or manually specified center',shapeWarning:{role:'advisory only',residualPx:'max(1.5,0.12*r)',edgeMin:'max(2,0.2*medianPeak)',rule:'12 consecutive weak, endpoint or outlying rays, or p90 residual above threshold'},guard:{minCoverage:.95,minContrast8bit:2,minSupport:.5,residualPx:4,maxCenterShiftR0:.5,radiusR0:[.70,1.32]}}}:
    {diameter_um:'2 * umPerPx * sqrt(pixels / pi)',model:'OrganoIDNetData PDAC StarDist (ONNX)',weightsSHA256:'8f74fd1e209c5ef35045c409656d882575c659ae4a8bcf9b6631670c3e156e17',inferenceScale:+$('mag').value,prob:0.6355569184777367,nms:.3}),order:'focus',manualSelection:gs.some(g=>g.manualSet),side_um:+$('side').value,padding:$('edge').value,fields:info},null,2));
 await z.add('读我.txt','七次直径按原值严格上升，单次清晰分须达到 23 分且不低于该球七次中位数的 60%。选图结果不代表全组平均生长。核查 CSV 包含未入选记录，统计表仅包含已选且通过核查的目标。\r\n原图定位与居中记录.csv 的坐标对应完整输入图。裁图与测量记录.csv 的中心与裁剪位置、sourceXY 使用局部视野坐标。originalXY 使用完整原图坐标。坐标原点为左上角，像素中心为半整数。精修仅移动裁剪窗口，不旋转和重采样。选择期刊导出后，原位深TIFF 保存可支持源图的整数样本，原始裁图 PNG 为无新增标记的 8 位显示像素。七日对照.svg 内嵌 PNG，方框和文字独立。识别框只用于定位，轮廓图供复核。透明补边、JPEG 压缩 TIFF 等不提供原位深 TIFF，请看居中记录。原文件与完整元数据请另存。\r\n请先解压到本地目录。打开“单球七日生长.xlsx”的“七日图像”页，按视野编号和目标 ID 查看同一个球的七天图片。直径标注目录为原像素尺寸的 PNG，Excel 中嵌入的是带标注的 JPEG 预览。图片记录导出时的结果，修改表格数值不会重绘图片。在微序中校正轮廓并重新导出，可同步更新表格与图片。\r\n左上角显示 Day、视野编号和目标 ID。'+exportMethodNote()+'青色轮廓为常规结果，橙色轮廓表示请复核。缺测图的角框仅指示跟踪位置。手描覆盖自动结果。七日对照上排是统一尺度裁图，下排以同一倍率显示中心区域；上下排均以各自标尺为准。无新增标尺图可能仍有原图的烧录标尺。透明补边无原始信息。\r\n输入顺序定义 Day 1–7，原采集时刻见 CSV。'+(usingOuter()?'拟合直径 = 2 × 像素标定 × 拟合半径（像素）。手描等效圆直径':'等效圆直径')+' = 2 × 像素标定 × √(轮廓内像素数/π)。相对值 = 当日直径 / Day 1 直径 × 100%，净变化为相对值减去 100%。测量在添加新标尺和文字前的像素上完成。图片显示至小数点后一位，工作簿和 CSV 用未舍入值计算。缺测留空，无首日读数时不计算相对值。\r\n完整入选要求七次均定位同一球，可裁图，清晰度合格且实测直径严格递增。缺测不插值。工作簿第六页列出排名。默认按全部合格球的七日清晰分降序，40% 第20百分位、25% 中位数、20% 最弱帧、15% 平均值。局部区圆环仅定位。不同视野的局部区编号及目标 ID 请与视野一起使用。请结合原始图像核查合并、遮挡、异常变化和失焦。原图左上角为裁剪坐标原点。增长与对焦核查表中的外缘拟合参考直径来自 192 条射线，仅供核查。'+(usingOuter()?'独立外缘拟合以 128 条射线逐帧拟合圆。轮廓坐标.json 中的 circle.x、circle.y 是局部视野的圆心坐标，circle.r 是原始像素单位的半径。128 个轮廓顶点仅用于显示。CSV 中的原图拟合圆心 X、Y 使用完整原图坐标。主测拟合半径、支持比例和原图拟合圆心仅在拟合成功时有值。圆周绝对残差 P90 和最长弱或偏离弧段仅提示核对形态，未触发也不能证明目标为圆。请勿把拟合圆径与手描等效径直接混为同一口径。':'StarDist 多边形用于显示，直径按栅格掩膜计算。归属邻球的重叠像素已扣除，数量见 overlapPixels。原模型来自 Kulkarni et al. OrganoIDNetData，doi:10.5281/zenodo.10643410，CC BY 4.0。PDAC 训练权重转为 ONNX，未重新训练。跨组织应用需要核查。'));
 progress('打包完成',written+' 张直径图',1);download(z.finish(),'微序3.8_图文结果_'+targets.length+'个目标.zip')
}
$('exportFigures').onclick=()=>task('准备所选图片',separateFigures);
$('save').onclick=()=>task('准备导出',()=>exportJob(groups));
$('saveView').onclick=()=>task('准备导出',()=>exportJob([current()]));
$('excel').onclick=()=>task('准备工作簿',()=>exportJob(groups,true));

let activeMeasurement=measurementKey();
function changeMeasurement(){
 const key=measurementKey();
 $('mag').disabled=usingOuter();show('outerGuide',usingOuter());
 txt('autoSeg',usingOuter()?'重新拟合':'重新分割');
 if(key===activeMeasurement)return;
 if(groups.length)try{assertCurrent(groups)}catch(e){
  $('diameterMethod').value=activeMeasurement==='outer'?'outer':'star';
  if(activeMeasurement.startsWith('star:'))$('mag').value=activeMeasurement.split(':')[1];
  $('mag').disabled=usingOuter();show('outerGuide',usingOuter());txt('autoSeg',usingOuter()?'重新拟合':'重新分割');
  notice(e.message+' 算法和已有测量保持不变。');return
 }
 activeMeasurement=key;
 if(!groups.length)return;
 for(const g of groups)for(const tr of g.pool){
  delete tr.autoMasks;
  for(const pt of tr.points){
   const m=pt?.measure;
   if(m&&m.method!=='手描轮廓'&&m.method!=='人工排除')delete pt.measure
  }
 }
 for(const g of groups)for(const r of [...g.full,...g.weak])r.boxes.forEach((q,i)=>centerCrop(g,r,i));
 gradeRows(groups);chooseCurrent();draw(true);return recheckGrowth()
}
$('diameterMethod').onchange=$('mag').onchange=changeMeasurement;
changeMeasurement();
