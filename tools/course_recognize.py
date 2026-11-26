"""Local file recognition; no LLM and no network. Receives original bytes through stdin."""
import csv, io, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path


def execute(args, timeout=90):
    result = subprocess.run(args, capture_output=True, timeout=timeout, env={**os.environ,'OMP_THREAD_LIMIT':'2'})
    if result.returncode:
        raise ValueError('本地识别工具执行失败：'+result.stderr.decode('utf-8','replace')[-350:])
    return result.stdout


def workbook(data):
    if data[:4] == b'\xd0\xcf\x11\xe0':
        try:
            import xlrd
            book = xlrd.open_workbook(file_contents=data, formatting_info=True)
            grids=[]
            for sheet in book.sheets()[:12]:
                if sheet.nrows>1000 or sheet.ncols>128: continue
                g=[[str(sheet.cell_value(i,j)) if sheet.cell_type(i,j)!=2 else str(int(sheet.cell_value(i,j))) if sheet.cell_value(i,j).is_integer() else str(sheet.cell_value(i,j)) for j in range(sheet.ncols)] for i in range(sheet.nrows)]
                for a,b,c,d in sheet.merged_cells:
                    for i in range(a,b):
                        for j in range(c,d):g[i][j]=g[a][c]
                grids.append(g)
            return {'grids':grids,'format':'Excel XLS（BIFF）'}
        except ImportError: pass
    elif data[:4]==b'PK\x03\x04':
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if len(z.infolist())>3000 or sum(x.file_size for x in z.infolist())>80*1024*1024:raise ValueError('工作簿解压体积过大')
        try:
            import openpyxl
            book=openpyxl.load_workbook(io.BytesIO(data),data_only=True,read_only=False,keep_links=False)
            grids=[]
            for sheet in book.worksheets[:12]:
                if sheet.max_row>1000 or sheet.max_column>128:continue
                g=[['' if c.value is None else str(c.value) for c in row] for row in sheet.iter_rows()]
                for m in sheet.merged_cells.ranges:
                    for i in range(m.min_row-1,m.max_row):
                        for j in range(m.min_col-1,m.max_col):g[i][j]=g[m.min_row-1][m.min_col-1]
                grids.append(g)
            return {'grids':grids,'format':'Excel 工作簿'}
        except (ImportError,ValueError,KeyError,OSError):pass
        except Exception as e:
            if type(e).__name__ not in ('InvalidFileException','BadZipFile'):raise
    # Optional existing LibreOffice handles old formats without changing the user's source.
    office=shutil.which('soffice') or shutil.which('libreoffice')
    if not office: raise ValueError('需要本地表格解析组件。运行 setup-import.bat 安装 xlrd/openpyxl；ODS/XLSB 可使用已安装的 LibreOffice。')
    with tempfile.TemporaryDirectory() as temp:
        p=Path(temp);src=p/('input.xls' if data[:4]==b'\xd0\xcf\x11\xe0' else 'input.ods' if data[:4]==b'PK\x03\x04' else 'input.xml');src.write_bytes(data)
        out=p/'out';out.mkdir();execute([office,'-env:UserInstallation='+ (p/'profile').as_uri(),'--headless','--convert-to','xlsx','--outdir',str(out),str(src)],45)
        dest=out/'input.xlsx'
        if not dest.exists():raise ValueError('不能解析此工作簿')
        return workbook(dest.read_bytes())


def group_lines(words):
    lines=[]
    for x,y,w,h,t,c in sorted(words,key=lambda v:v[1]+v[3]/2):
        mid=y+h/2
        if lines and abs(mid-lines[-1][0])<max(5,h*.55):lines[-1][1].append((x,y,w,h,t,c))
        else:lines.append([mid,[(x,y,w,h,t,c)]])
    return [(y,''.join(v[4] for v in sorted(row,key=lambda v:v[0])),min(v[5] for v in row),row) for y,row in lines]


def recognize_image(im):
    from PIL import Image,ImageOps
    tess=os.getenv('TESSERACT_EXE') or shutil.which('tesseract')
    if not tess and os.name=='nt':
        candidate=Path(os.environ.get('ProgramFiles','C:/Program Files'))/'Tesseract-OCR'/'tesseract.exe'
        if candidate.exists():tess=str(candidate)
    if not tess:raise ValueError('未找到本机 Tesseract OCR。请安装 Tesseract 并启用简体中文 chi_sim；无需大模型。')
    im=ImageOps.exif_transpose(im).convert('RGB')
    if im.width*im.height>24_000_000:raise ValueError('图片像素过大')
    scale=min(3, max(1,1840/im.width));im=im.resize((round(im.width*scale),round(im.height*scale)))
    with tempfile.TemporaryDirectory() as temp:
        p=Path(temp)/'input.png';im.save(p)
        raw=execute([tess,str(p),'stdout','-l','chi_sim','--psm','11','tsv'],100).decode('utf-8','replace')
    words=[]
    for r in csv.DictReader(io.StringIO(raw),delimiter='\t'):
        if r['level']=='5' and r['text'].strip():words.append(tuple(float(r[k]) for k in ('left','top','width','height'))+(r['text'].strip(),float(r['conf'])))
    # Identify weekday anchors from OCR geometry, not a hard-coded screenshot template.
    daymap=dict(zip('一二三四五六日天',range(1,9)));daymap['天']=7
    headers=[]
    for y,_,_,line in group_lines(words):
        line=sorted(line,key=lambda r:r[0]);hits=[]
        for i,v in enumerate(line):
            m=re.fullmatch(r'(?:星期|周)([一二三四五六日天])',v[4]);
            if m:hits.append((daymap[m[1]],v[0]+v[2]/2))
            elif v[4] in ('星期','周') and i+1<len(line) and line[i+1][4] in daymap and line[i+1][0]-v[0]-v[2]<40*scale:
                n=line[i+1];hits.append((daymap[n[4]],(v[0]+n[0]+n[2])/2))
        if len(hits)>len(headers):headers=hits;header_y=y
    if len(headers)<2:return {'rows':[],'errors':['未定位到星期表头，无法可靠匹配课程位置。可在下方手动补录。'],'format':'图片 OCR','rawText':'\n'.join(x[1] for x in group_lines(words))[:16000]}
    headers.sort(key=lambda x:x[1]);gaps=[headers[i+1][1]-headers[i][1] for i in range(len(headers)-1)];gap=sorted(gaps)[len(gaps)//2];left=headers[0][1]-gap/2
    axis=[v for v in words if v[0]+v[2]/2<left and v[1]>header_y]
    times={};axis_periods=[];axis_lines=group_lines(axis)
    for i,(y,t,_,_) in enumerate(axis_lines):
        m=re.search(r'(\d{1,2})[-–—~至](\d{1,2})节',t)
        if m:
            a,b=map(int,m.groups());clock=next((re.search(r'(\d{1,2}:\d{2})[-–—~至](\d{1,2}:\d{2})',q[1]) for q in axis_lines[i:i+3] if re.search(r'\d{1,2}:\d{2}[-–—~至]\d{1,2}:\d{2}',q[1])),None)
            if 1<=a<=b<=13 and clock:
                for n in range(a,b+1):times[n]=[clock[1].zfill(5),clock[2].zfill(5)]
                axis_periods.append((y,a,b))
    rows=[];errors=[]
    for day,cx in headers:
        col=[v for v in words if v[1]>header_y+8*scale and abs(v[0]+v[2]/2-cx)<gap*.49]
        lines=group_lines(col)
        for i,(y,t,confidence,_) in enumerate(lines):
            # OCR often misreads 周/节; bracket and numeric evidence is required.
            m=re.search(r'(\d{1,2})(?:[-–—~至](\d{1,2}))?[周同用田]?\s*[\[【(（](\d{1,2})(?:[-–—~至](\d{1,2}))?[节池村]?[\]】)）]?',t)
            if not m:continue
            w1,w2,p1,p2=int(m[1]),int(m[2] or m[1]),int(m[3]),int(m[4] or m[3]);
            if not(1<=w1<=w2<=52 and 1<=p1<=p2<=13):continue
            name=lines[i-1][1].strip() if i else ''
            if not name:continue
            room=''
            for _,s,_,_ in lines[i+1:i+4]:
                if re.search(r'楼|教室|校区',s):room=re.sub(r'[\[【].*','',s);break
            c={'day':day,'name':name,'room':room,'w1':w1,'w2':w2,'p1':p1,'p2':p2,'uncertain':True,'source':name+' / '+t}
            if p1 in times and p2 in times:c.update(start=times[p1][0],end=times[p2][1])
            rows.append(c)
    # Same day/week/period often repeats in every cell of a multi-period course.
    # Keep alternatives as evidence. Rank only observed labels; never invent a label.
    from collections import Counter,defaultdict
    buckets=defaultdict(list)
    global_names=Counter(x['name'] for x in rows)
    for r in rows:buckets[(r['day'],r['p1'],r['p2'],r['w1'],r['w2'])].append(r)
    result=[]
    def rank(name, count):
        chinese=len(re.findall(r'[\u3400-\u9fff]',name))
        return (bool(chinese),global_names[name],count[name],chinese)
    for k,items in sorted(buckets.items()):
        count=Counter(x['name'] for x in items)
        names=sorted(count,key=lambda n:rank(n,count),reverse=True)
        r=next(x.copy() for x in items if x['name']==names[0]);r['alternatives']=names
        r['source']='；'.join(dict.fromkeys(x['source'] for x in items))
        if len(names)>1:
            errors.append('同一时段存在不同文字候选，请核对（如实际多门课程请手动补充）：'+ ' / '.join(names))
        result.append(r)
    # A contained period range of the same name/day/week can be a reading variation.
    # Do not discard it silently: keep both, flagged for review.
    for r in result:
        r['suggestions']=sorted({x['name'] for x in result if x['w1']==r['w1'] and x['w2']==r['w2']},key=lambda n:rank(n,global_names),reverse=True)[:12]
    if len(headers)<7:errors.append('图片只定位到 '+str(len(headers))+' 个星期列；未显示的星期不能视为空课。')
    if not times:errors.append('未可靠识别作息时间，必须检查节次对应时间。')
    errors.append('图片文字可能误识别或漏识别，请对照原图确认全部课程。')
    return {'rows':result,'errors':errors,'format':'图片 OCR（本地）','times':times,'rawText':'\n'.join(x[1] for x in group_lines(words))[:16000]}


def main(data):
    if data.startswith((b'\xd0\xcf\x11\xe0',b'PK\x03\x04',b'<?xml')):return workbook(data)
    if data.startswith(b'%PDF'):
        import fitz
        doc=fitz.open(stream=data,filetype='pdf');from PIL import Image
        if len(doc)>5:raise ValueError('PDF 超过5页，请分成课表页后导入')
        results=[]
        for page in doc:
            pix=page.get_pixmap(matrix=fitz.Matrix(1.6,1.6),alpha=False);results.append(recognize_image(Image.frombytes('RGB',(pix.width,pix.height),pix.samples)))
        return {'rows':[c for r in results for c in r['rows']],'errors':[e for r in results for e in r['errors']],'format':'PDF 本地 OCR','rawText':'\n'.join(r.get('rawText','') for r in results)}
    from PIL import Image
    return recognize_image(Image.open(io.BytesIO(data)))

if __name__=='__main__':
    try:print(json.dumps(main(sys.stdin.buffer.read(20*1024*1024+1)),ensure_ascii=False))
    except ImportError as e:print(json.dumps({'error':'缺少本地解析依赖，请运行 setup-import.bat：'+str(e)},ensure_ascii=False))
    except Exception as e:print(json.dumps({'error':str(e)},ensure_ascii=False))
