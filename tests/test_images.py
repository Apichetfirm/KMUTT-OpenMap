import unittest,tempfile,pathlib,json,subprocess,sys,shutil,shlex,concurrent.futures
from PIL import Image,__version__ as pillow_version
ROOT=pathlib.Path(__file__).resolve().parents[1]
class ImageTools(unittest.TestCase):
 def test_development_server_is_loopback_only(self):
  command=shlex.split(json.loads((ROOT/'package.json').read_text())['scripts']['dev']);command[0]=sys.executable;command.insert(1,'-u');command[command.index('8080')]='0'
  with tempfile.TemporaryDirectory() as tmp:
   with subprocess.Popen(command,cwd=tmp,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True) as process:
    pool=concurrent.futures.ThreadPoolExecutor(max_workers=1)
    try:
     banner=pool.submit(process.stdout.readline).result(timeout=10)
     self.assertIn('Serving HTTP on 127.0.0.1 ',banner)
     launchers=[line for line in (ROOT/'START_WINDOWS.bat').read_text().splitlines() if '-m http.server' in line]
     self.assertEqual(len(launchers),2)
     for line in launchers:self.assertIn('--bind 127.0.0.1',line)
    finally:
     process.terminate();process.wait(timeout=5);pool.shutdown(wait=True)
 def test_imagemath_stays_unused_while_its_advisory_is_ignored(self):
  # CI ignores CVE-2026-137940 only because no project tool calls the affected module.
  for script in (ROOT/'scripts').glob('*.py'):
   self.assertNotIn('ImageMath',script.read_text(encoding='utf-8'),script.name)
 def test_optimized_derivatives_and_private_pixel_features(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);image=Image.new('RGB',(1200,900),'#8db5bd');exif=Image.Exif();exif[271]='Synthetic fixture metadata';source=root/'source.jpg';image.save(source,exif=exif)
   metadata={'id':'synthetic','license':'CC0-1.0','review_status':'approved-for-publication','photographer':'Synthetic fixture','source':'https://example.org/test','attribution':'Synthetic QA only','reviewer':'QA','reviewed_on':'2026-11-02'};meta=root/'metadata.json';meta.write_text(json.dumps(metadata))
   subprocess.run([sys.executable,str(ROOT/'scripts/optimize-building-images.py'),str(source),str(meta),str(root/'derivatives')],check=True,capture_output=True)
   self.assertEqual(len(list((root/'derivatives').glob('*.webp'))),3)
   for file in (root/'derivatives').glob('*.webp'):
    with Image.open(file) as result:self.assertFalse(result.getexif());self.assertLess(file.stat().st_size,120000)
   output=root/'features.json';subprocess.run([sys.executable,str(ROOT/'scripts/extract-photo-features.py'),str(source),str(meta),str(output)],check=True,capture_output=True)
   features=json.loads(output.read_text());self.assertEqual(features['width'],1200);self.assertEqual(len(features['image_sha256']),64);self.assertAlmostEqual(sum(x['pixel_fraction'] for x in features['dominant_image_colors']),1);self.assertTrue(features['extractor'].startswith('Pillow '+pillow_version+' /'))
 def test_unreviewed_rights_are_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);meta=root/'metadata.json';meta.write_text('{}')
   for script in ['optimize-building-images.py','extract-photo-features.py']:
    result=subprocess.run([sys.executable,str(ROOT/'scripts'/script),str(root/'missing.jpg'),str(meta),str(root/'output')],capture_output=True,text=True)
    self.assertNotEqual(result.returncode,0);self.assertIn('rights' if 'extract' in script else 'license',result.stderr.lower())
 def test_optimizer_metadata_cannot_enter_published_directories(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);repo=root/'repo';(repo/'scripts').mkdir(parents=True)
   script=repo/'scripts/optimize-building-images.py';shutil.copyfile(ROOT/'scripts/optimize-building-images.py',script)
   image=root/'source.png';Image.new('RGB',(30,20),'red').save(image)
   meta=root/'metadata.json';meta.write_text(json.dumps({'id':'synthetic','license':'CC0-1.0','review_status':'approved-for-publication','photographer':'Synthetic fixture','source':'https://example.org/test','attribution':'Synthetic QA only','reviewer':'QA','reviewed_on':'2026-11-02','private_analysis':'Do not publish this private sidecar'}))
   output=repo/'data/private-derivatives'
   result=subprocess.run([sys.executable,str(script),str(image),str(meta),str(output)],capture_output=True,text=True)
   self.assertNotEqual(result.returncode,0);self.assertIn('work/',result.stderr);self.assertFalse(output.exists())
if __name__=='__main__':unittest.main()
