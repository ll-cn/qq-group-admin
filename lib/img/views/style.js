// src/img/views/style.ts
const css = `
main .report{--ink:var(--deep);border-top:8px solid var(--ink);padding:12px 36px 24px}
.report.orange{--ink:#b95700}.report.green{--ink:#047965}.report.red{--ink:#b33840}
.report .subject{padding:26px 0;color:var(--ink);font-size:38px;line-height:1.35}
.report .avatar{width:92px;height:92px}
.report .counts{display:flex;gap:16px;margin:4px 0 18px}
.report .counts>div{flex:1;text-align:center;border-radius:18px;padding:14px;background:var(--pale)}
.report .counts b{font-size:46px;color:var(--ink);font-variant-numeric:tabular-nums}
.report .field strong{flex:none}

*{box-sizing:border-box}
html,body{margin:0;width:1000px;background:#f6f5ef;color:#19394a;font:29px/1.45 "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
body>div{background:linear-gradient(var(--pale),#f6f5ef 580px)}
header{position:relative;color:white;background:var(--deep)}
.coast{position:absolute;bottom:0;right:0;width:1000px;height:300px}
article{position:relative;padding:43px 0 64px 50px;width:650px;min-height:300px}
.brand,footer,footer span,h2,.badge,.row,.alert,.tool,.targets{display:flex;align-items:center}
.brand{font-size:24px;font-weight:600;gap:14px;color:#fff1c7;letter-spacing:3px}
.brand i{width:42px;height:2px;background:#fff1c7}
h1{font-size:66px;line-height:1.22;margin:19px 0 12px;letter-spacing:4px}
.sub{font-size:27px;white-space:pre-line;text-shadow:0 2px 6px #102c3b66}
main{position:relative;margin:-30px 34px 0}
section{padding:12px 30px;background:#fffefa;border:2px solid #fff;border-radius:24px;box-shadow:0 6px 14px #1836510f, inset 0 0 0 1px #dce2dc}
footer{padding:30px 46px;justify-content:space-between;font-size:23px;color:#536875}
footer span{gap:10px}
svg,strong,.badge,em{flex-shrink:0}
small{display:block;color:#516673;font-size:25px;white-space:pre-line}
b{font-size:32px}
strong{color:var(--deep);font-weight:650}
h2{gap:15px;margin:30px 0 17px;font-size:33px;color:var(--deep)}
h2:before{content:"";background:#e8aa51;width:15px;height:15px;transform:rotate(45deg)}
h2 small{margin-left:auto;font-weight:500}
main>h2:first-child{background:#fffefa;margin:0;padding:24px 30px 6px;border-radius:24px 24px 0 0}
main>h2:first-child+div,main>h2:first-child+section{border-radius:0 0 24px 24px;background:#fffefa;box-shadow:0 8px 16px #1836510d}
.tiles,.grid,.podium,.overview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px}
.tiles{grid-template-columns:repeat(3,1fr);gap:1px;padding:13px 20px 24px}
.tiles section{box-shadow:none;border:none;text-align:center;border-radius:0;padding:5px}
.tiles section+section{border-left:2px solid #e2e7e5}
.tiles .badge{margin:0 auto 8px}
.tool{gap:20px;padding:23px 2px}
.tool:nth-child(n+3),.row+.row{border-top:2px solid #e7eae6}
.tool:last-child:nth-child(odd){grid-column:1/-1}.timer em{max-width:62%}.field span{min-width:0}.tool small{margin-top:6px;font-size:26px}
.badge{width:76px;height:76px;border-radius:22px;justify-content:center;background:#dff3f5;color:#107988}
.dawn{background:#ffe7d3;color:#ac4928}.dusk{background:#eee6fa;color:#715197}.jade{background:#daf4e7;color:#087461}.night{background:#e2ebfc;color:#315689}
.tip,.alert{padding:22px 28px;background:var(--pale);color:var(--deep);border-radius:19px;margin-top:24px;font-size:27px;white-space:pre-line}
.alert{background:#ffebd9;color:#913e22;gap:22px}
main>.alert:first-child{margin:0 0 18px}
.row{padding:22px 0;gap:20px;min-width:0;white-space:pre-wrap}
.field{justify-content:space-between}.field strong{max-width:40%}.field span{text-align:right}
.grow{flex:1;min-width:0}
.row>strong:first-child:not(.field strong){font-size:28px;padding:6px 13px;background:var(--pale);border-radius:12px}
.wide{grid-column:1/-1}.hint{color:var(--mid);font-size:26px}
.overview .row{align-items:start;flex-direction:column;gap:7px;border:none}
.overview strong{font-size:25px;max-width:100%}
.overview .row span{font-size:33px;font-weight:650;text-align:left}
.overview .row:last-child{grid-column:1/-1;border-top:2px solid #e7eae6}
em{padding:5px 16px;border-radius:14px;background:var(--pale);font-size:26px;font-style:normal;color:var(--deep);max-width:100%}
.field.stacked{align-items:stretch;flex-direction:column;gap:8px}
.field.stacked strong{max-width:100%}
.field.stacked span{text-align:left}
.score{max-width:35%;min-width:0}
.podium section{min-width:0}
.podium b{display:block}
.off{background:#edf0ef;color:#546675}
.words{display:flex;flex-wrap:wrap;gap:15px;padding:35px}
.apply{align-items:flex-start}.apply small{margin-top:8px;font-size:28px}
.apply .risk{color:#983811;background:#ffeedc;padding:8px 14px;border-radius:10px}
.challenge{text-align:center;padding:40px 48px;white-space:pre-line}
.targets{justify-content:center;gap:28px;margin:32px 0}
.targets b{font:bold 88px/160px system-ui;width:172px;border-radius:24px;color:var(--deep);background:linear-gradient(150deg,#fcf7ff,var(--pale));border:3px solid #b9a5cf;box-shadow:0 6px #d6c7e8}
.podium{display:flex;justify-content:center;gap:16px;margin-bottom:22px}
.podium section{width:calc((100% - 32px)/3);padding:25px 10px;text-align:center;border-top:8px solid #9db5cb;background:linear-gradient(#e7f0fa,#fffefa 60%);margin-top:32px}
.podium section:first-child{order:1;margin-top:0;background:linear-gradient(#ffdf98,#fffefa 68%);border-color:#ecaa3a}
.podium section:last-child:nth-child(3){order:2;background:linear-gradient(#f8d7c3,#fffefa 60%);border-color:#d2875c}
.podium strong{font:bold 26px system-ui;letter-spacing:3px}
.avatar{width:70px;height:70px;position:relative;display:grid;place-items:center;color:var(--deep);font-weight:bold;flex:none;background:var(--pale);border-radius:50%;overflow:hidden}
.avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.podium .avatar{margin:14px auto;border:5px solid white;width:95px;height:95px;font-size:42px;box-shadow:0 4px 15px #152d4422}
.podium section:first-child .avatar{height:119px;width:119px}
.count{color:var(--deep);font-size:40px;font-weight:bold}
.count small{display:inline}.podium small{font-size:23px}
.score{text-align:right}
.track{margin-top:9px;background:#f1e9e4;height:9px;border-radius:8px}
.track div{background:linear-gradient(90deg,#cf6443,#efae54);height:100%;border-radius:8px}
`;

export { css };