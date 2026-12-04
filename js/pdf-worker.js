const runtime='https://cdn.jsdelivr.net/pyodide/v0.28.3/full/';
// Keep this pure-Python wheel in sync with tools/requirements.txt.
const reportlab='../tools/vendor/reportlab-4.4.10-py3-none-any.whl';
const reportlabIntegrity='sha256-WryBV0auK8ROf/JduWgU+SE0nKgUyZLH6sPCYCm/fCQ=';

async function bytes(url,options){
  const response=await fetch(url,options);
  if(!response.ok)throw new Error(`Could not load ${new URL(url,self.location.href).pathname} (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

self.onmessage=async({data:{categories}})=>{
  try{
    const wheelRequest=bytes(reportlab,{integrity:reportlabIntegrity});
    const assets=Promise.all(['tools/generate_wine_list_pdf.py?v=5','fonts/noto-serif-tc/Regular.ttf',
      'images/tin-lung-heen-logo.png'].map(path=>bytes('../'+path)));
    const startRuntime=async()=>{
      importScripts(runtime+'pyodide.js');
      const python=await loadPyodide({indexURL:runtime});
      await python.loadPackage(['pillow','charset-normalizer']);
      return python;
    };
    const [python,wheel,[source,font,logo]]=await Promise.all([startRuntime(),wheelRequest,assets]);
    python.unpackArchive(wheel,'zip',{extractDir:'/pdf/vendor'});
    const fs=python.FS;
    fs.mkdirTree('/pdf/tools');fs.mkdirTree('/pdf/fonts/noto-serif-tc');fs.mkdirTree('/pdf/images');
    fs.writeFile('/pdf/tools/generate_wine_list_pdf.py',source);
    fs.writeFile('/pdf/fonts/noto-serif-tc/Regular.ttf',font);
    fs.writeFile('/pdf/images/tin-lung-heen-logo.png',logo);
    fs.writeFile('/pdf/wines.js',`window.WINE_DATA = ${JSON.stringify(categories)};\n`);
    python.runPython(`
import sys
from pathlib import Path
sys.path[:0] = ['/pdf/vendor', '/pdf/tools']
import generate_wine_list_pdf as pdf
root = Path('/pdf')
data = pdf.load_wine_data(root / 'wines.js')
feature = pdf.first_feature(data)
`);
    const image=python.runPython("feature.get('image', '') if feature else ''");
    if(typeof image==='string'&&/^images\/[a-z0-9][a-z0-9_.-]*\.(png|jpe?g|webp)$/i.test(image)){
      fs.writeFile('/pdf/'+image,await bytes('../'+image));
    }else if(image&&!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image)){
      python.runPython("feature.pop('image', None)");
    }
    python.runPython(`
generated_at = pdf.datetime.now(pdf.HONG_KONG_TIME)
pdf.build_pdf(data, root, root / 'wine-list.pdf', pdf.register_fonts(None),
              pdf.count_distinct_wines(data), pdf.format_updated_date(generated_at))
`);
    const pdf=fs.readFile('/pdf/wine-list.pdf');
    self.postMessage({pdf},[pdf.buffer]);
  }catch(error){
    self.postMessage({error:String(error.message||error)});
  }
};
