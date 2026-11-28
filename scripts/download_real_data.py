"""Download public primary-source datasets and verify frozen SHA-256 digests."""
from pathlib import Path
import argparse, hashlib, json, urllib.request

ROOT=Path(__file__).resolve().parents[1]
SOURCES={
 'hvac.csv':{'url':'https://raw.githubusercontent.com/unina-sfere/NN4MSP/cbf8d27851c78dced2ce35c7b5798c69acbc1f42/NN4MSP/data/HVAC_data.csv','sha256':'846b4ed6e9a1c8fe905f77a05dfe8f4f04cdc9599437fc4ee7861a67988027e5','license':'Upstream repository GPL-3.0; preserve upstream license; no separate data license stated','source':'https://github.com/unina-sfere/NN4MSP','kind':'real passenger-coach HVAC measurements','bytes':7100567},
 'metropt3.zip':{'url':'https://archive.ics.uci.edu/static/public/791/metropt%2B3%2Bdataset.zip','sha256':'aab991a970e58210de853bb8078ce0e63abb4d9412fdc5c79792dae3d8e1721a','license':'CC BY 4.0','source':'https://archive.ics.uci.edu/dataset/791/metropt+3+dataset','kind':'real metro APU telemetry; not passenger-coach HVAC','bytes':218381995},
 'traficom-rolling-stock.zip':{'url':'https://eservices.traficom.fi/LicensesServices/Forms/RautateidenKalustorekisteri.aspx?download=zip','sha256':'2ea534bcf28c398aba96aa642886a4aa8cb14ae9c8cd5460437893475eea043d','license':'CC BY 4.0','source':'https://tieto.traficom.fi/en/open-data','kind':'Finnish railway vehicle register snapshot 2022-06-21','bytes':52422},
 'faultseg-coco.zip':{'url':'https://zenodo.org/api/records/13162335/files/Labeled_data_coco-segmentation_JSON.zip/content','sha256':'0c8838b18689cd901083f9efe2a816ecc070969c7b3a282e1dd01d19ad06d189','license':'CC BY 4.0','source':'https://zenodo.org/records/13162335','kind':'real railway wheel images with augmented training views; diagnostic labels, no future failures','bytes':33947955},
}
def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(1<<20),b''):h.update(block)
    return h.hexdigest()
def run():
    parser=argparse.ArgumentParser();parser.add_argument('--raw-dir',type=Path,default=ROOT/'data/raw');args=parser.parse_args();args.raw_dir.mkdir(parents=True,exist_ok=True)
    for name,meta in SOURCES.items():
        dest=args.raw_dir/name
        if not dest.exists():
            temporary=dest.with_suffix(dest.suffix+'.partial')
            request=urllib.request.Request(meta['url'],headers={'User-Agent':'RT public railway research'})
            with urllib.request.urlopen(request,timeout=180) as incoming,temporary.open('wb') as out:
                for chunk in iter(lambda:incoming.read(1<<20),b''):out.write(chunk)
            temporary.replace(dest)
        actual=digest(dest)
        if actual!=meta['sha256']:raise ValueError(f'{name}: checksum changed; inspect source version before use: {actual}')
        print(name,dest.stat().st_size,'SHA256 verified',flush=True)
    output=ROOT/'data/real';output.mkdir(parents=True,exist_ok=True)
    (output/'source_manifest.json').write_text(json.dumps({'retrieved_local_date':'2026-11-29','sources':SOURCES,'nn4msp_commit':'cbf8d27851c78dced2ce35c7b5798c69acbc1f42'},ensure_ascii=False,indent=2))
if __name__=='__main__':run()
