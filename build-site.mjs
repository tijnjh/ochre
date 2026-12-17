import {build} from 'esbuild'
import {readFile, writeFile, rm, mkdir, copyFile} from 'node:fs/promises'

// The local build stays self-contained. On Pages, load the game after
// first paint and cache each texture independently across releases.
await rm('dist',{recursive:true,force:true})
await mkdir('dist',{recursive:true})
await copyFile('CREDITS.md','dist/CREDITS.md')
const {metafile}=await build({
 entryPoints:['main.js'],
 outdir:'dist/assets',
 publicPath:'/assets/',
 entryNames:'game-[hash]',
 assetNames:'[name]-[hash]',
 bundle:true,minify:true,metafile:true,
 loader:{'.mp3':'binary','.glb':'binary','.bin':'binary','.jpg':'file'}
})
const script=Object.keys(metafile.outputs).find(file=>file.endsWith('.js'))
const shell=await readFile('shell.html','utf8')
await writeFile('dist/index.html',shell+`
 return import('/${script.slice('dist/'.length)}')
}
ochreBoot.paint().then(()=>{ochreBoot.stage('Starting renderer');return ochreBoot.paint()}).then(()=>window.launchOchre()).catch(ochreBoot.fail)
</script>
`)
await writeFile('dist/_headers',`/assets/*
  Cache-Control: public, max-age=31536000, immutable
/
  Cache-Control: no-cache
`)
