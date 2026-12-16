export const root = company => ['artifacts','comunica-salvador','public','data','companies',company]
export const iso = date => date.toISOString().slice(0,10)
export const dayAfter = (date,n) => iso(new Date(Date.parse(date+'T12:00:00Z')+n*86400000))
export const dateBR = date => date ? date.split('-').reverse().join('/') : '—'
export function headcount(rows,period,today){
  const start=period+'-01'
  const end=iso(new Date(Date.UTC(+period.slice(0,4),+period.slice(5),0)))
  const last=end>today?today:end
  const known=rows.filter(r=>r.hireDate && r.hireDate<=last)
  const initial=known.filter(r=>r.hireDate<start&&(!r.terminationDate||r.terminationDate>=start)).length
  const hires=known.filter(r=>r.hireDate>=start).length
  const exits=known.filter(r=>r.terminationDate&&r.terminationDate>=start&&r.terminationDate<=last).length
  const final=initial+hires-exits
  return {initial,hires,exits,final,missing:rows.filter(r=>!r.hireDate).length,turnover:initial+final?((hires+exits)*100/(initial+final)).toFixed(1).replace('.',',')+'%':'—'}
}
export function ranges(start,end){
  if(!start||!end||end<start)return 0
  return 1+Math.round((Date.parse(end)-Date.parse(start))/86400000)
}
export function download(bytes,name){
  const url=URL.createObjectURL(new Blob([bytes.toUint8Array()],{type:'application/octet-stream'}))
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export async function readPDF(file){
  if(!file)return null
  if(file.size>700*1024)throw Error('Escolha um PDF de até 700 KB.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(String.fromCharCode(...bytes.slice(0,5))!=='%PDF-')throw Error('Escolha um arquivo PDF válido.')
  return bytes
}
