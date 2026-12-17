set -e
./node_modules/.bin/esbuild main.js --loader:.mp3=binary --loader:.bin=binary --loader:.glb=binary --loader:.jpg=dataurl --bundle --minify --outfile=bundle.js
{
 cat shell.html bundle.js
 cat <<'END'
}
ochreBoot.paint().then(()=>{ochreBoot.stage('Starting renderer',.12);return ochreBoot.paint()}).then(()=>window.launchOchre()).catch(ochreBoot.fail)
</script>
END
} > index.html
