set -eu
node assembly.mjs
session="ochre-clean-$(uuidgen)"
run(){ ba --session "$session" "$@"; }
run session.reset --request-key "$session"
run script "$PWD/ochre.baku.js" --root "$PWD" >/dev/null
run export.glb --path "$PWD/desert.glb"
run session.save --path "$PWD/desert.blend"
run script "$PWD/finish.baku.js" --root "$PWD" >/dev/null
run scene.validate
run export.glb --path "$PWD/Ochre.glb"
run session.save --path "$PWD/Ochre.blend"
run session.shutdown
