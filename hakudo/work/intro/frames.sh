S=/tmp/claude-0/s/106351762842/scratchpad; cd /home/user/codeX/hakudo
cat <<'L' | xargs -P 4 -L 1 sh -c 'timeout 60 node cli/render.mjs '$S'/t/tpl/$0.json '$S'/s1/img/$1.png --at $2 --scale 0.5 >/dev/null 2>&1 || echo "失敗 $0 $2"'
launch launch1 2.6
launch launch2 9.2
launch launch3 20.6
award award1 3.0
award award2 6.8
sale sale1 3.0
sale sale2 8.4
stage stage1 5.6
yado yado1 3.4
yado yado2 8.2
tabi tabi1 3.4
tabi tabi2 15.2
howto howto1 2.4
howto howto2 19.4
night night1 2.6
night night2 8.0
reel reel1 2.6
reel reel2 5.2
report report1 12.6
comic comic1 5.8
kosaku kosaku1 2.6
shikumi shikumi1 7.4
single single1 17.8
single single2 3.4
lyrics lyrics1 2.6
trailer trailer1 20.2
recruit recruit1 2.6
saas saas1 3.9
L
for a in "bread1 5.4" "bread2 9.6" "bread3 14" "bread4 26"; do set -- $a; timeout 60 node cli/render.mjs skill/examples/bakery.json $S/s1/img/$1.png --at $2 >/dev/null 2>&1 & done; wait
