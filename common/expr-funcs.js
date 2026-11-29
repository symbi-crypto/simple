/* ============================================================
   common/expr-funcs.js — 自定义公式解析器「单一真源」
   v0.9915：把 etf/cb × 回测页/策略页四份内嵌 WufuExpr 抽到本文件。

   · 骨架（canonId / tokenize / Parser / evalNum / validate / arity 校验）
     只保留一份，四页共用，杜绝「改一页漏三页」。
   · 表数据按「共有段 + 系统专属段」组装：
       ALIAS_COMMON(53) + ALIAS_EXTRA[etf|cb]
       FIELDS: ETF 49 项；CB = BASE(22) + HIST(7) + TECH(10) + POS(9) = 48 项
       FUNCS : HEAD(12) + SLOPE + MID(6 + 5 条件类) + TECH(10 细分) + TAIL(19) = 53
       v0.9920：**函数栏**=英文 id + 中文名→说明栏 + FUNC_CATS(9 类)；**字段栏**维持中文 f.cn + 3 组
     v0.9916 定稿：四页表逐字节一致；CB 3 个简化口径只保留 legacy 只读兼容，不对外暴露。
     v0.9917：第一批果仁式条件类函数（IF / CROSSOVER / CROSSUNDER / COUNTDAYS / BARSLAST）。
     v0.9918：第二批持仓/候选股上下文字段（9 个，见契约 §19）。
     v0.9919：公式编辑器英文 id + 中文进说明 + 果仁网式分类（契约 §20）。
     v0.9920：纠正范围——只有函数英文化；字段栏完整回退中文（契约 §21）。
     v0.9921：CB 简化口径（macd/kdj/boll 与 CB_*）彻底删净；技术统一 10 细分、
              最新函数表与 9 个持仓字段保留（契约 §22）。
     v0.9922：CB 字段表对齐因子管理面板 base/hist + 技术 10 + 持仓 9（契约 §23）；
              ETF 字段表与四页函数表不动。
   · profile：'etf-tool' / 'etf-index' / 'cb-tool' / 'cb-index'
     四页只传 profile 名；新增通用函数改一处共有段即可四页生效。
   · 本版不加任何函数、不改任何口径；求值仍由各页 exprCallAt 提供 ctx。
   ============================================================ */
(function () {
  var ALIAS_COMMON = {"后复权收盘价":"close","未复权收盘价":"rawclose","后复权开盘价":"open","后复权最高价":"high","后复权最低价":"low","开盘价":"open","最高价":"high","最低价":"low","成交量":"volume","成交额":"amount","换手率":"turnover","单位净值":"nav","溢价率均值":"premium","溢价率":"premium","引用":"ref","差分":"delta","均线":"ma","指数移动平均":"ema","平滑均线":"sma","加权均线":"wma","动态均线":"dma","求和":"sum","乘积":"product","最大值":"max","最小值":"min","标准差":"std","绝对值":"abs","变动率":"roc","对数":"log","净值":"close","净值涨幅":"nav_roc","乖离率":"bias","收益波动率":"vol","涨幅":"roc","涨幅动量":"roc","N日均线":"ma","ATR":"atr","斜率动量":"slope_r2","加权斜率动量":"wslope_r2","R²阈值":"r2","拟合优度R²":"r2","风险调整动量":"risk_adj","日内振幅":"amplitude","振幅":"amplitude","日内位置":"position","RSI":"rsi","放量比":"vol_ratio","RSRS":"rsrs","平均相关度":"avg_corr","收盘vs前均线":"c_vs_ma_lag","均线vs均线":"ma_vs_ma","均线vs前均线":"ma_vs_ma_lag","N日前均线":"ma_lag","MACD_DIF":"macd_dif","MACD_DEA":"macd_dea","MACD_BAR":"macd_bar","KDJ_RSV":"kdj_rsv","KDJ_K":"kdj_k","KDJ_D":"kdj_d","KDJ_J":"kdj_j","布林带上线":"boll_up","布林带中线":"boll_mid","布林带下线":"boll_dn","BOLL_UP":"boll_up","BOLL_MID":"boll_mid","BOLL_DN":"boll_dn","MACD":"macd_bar","如果":"if","条件取值":"if","金叉":"crossover","上穿":"crossover","死叉":"crossunder","下穿":"crossunder","满足天数":"countdays","统计天数":"countdays","计数天数":"countdays","距上次":"barslast","上次距今":"barslast","距上次触发":"barslast","是否持仓":"is_holding","ISHOLD":"is_holding","当前仓位":"cur_weight","CURWEIGHT":"cur_weight","当前排名":"cur_rank","CURRANK":"cur_rank","RANK":"cur_rank","冷却剩余":"cooldown_left","COOLDOWNLEFT":"cooldown_left","持有天数":"hold_days","HOLDDAYS":"hold_days","POSDAYS":"hold_days","买入价":"buy_px","BUYPX":"buy_px","买入后涨幅":"buy_gain","BUYGAIN":"buy_gain","持仓最高价":"pos_hi","POSHI":"pos_hi","买入后回撤":"buy_dd","BUYDD":"buy_dd"};
  var ALIAS_EXTRA = {"etf":{},"cb":{"转股溢价率":"prem_now","收盘价":"close","双低":"dbl_low","纯债价值":"bond_floor","纯债溢价率":"bond_prem","发行规模(亿)":"issue_scale","前收盘价":"prev_close","成交额(万)":"amount_now","成交量(手)":"volume_now","转股价值":"conv_val","涨跌幅":"roc","换手率(当日)":"turnover_now","上市天数":"list_days","剩余年限":"remain_y","强赎触发价比率":"redeem_ratio","当日涨停标记":"zt_flag","当日跌停标记":"dt_flag","剩余规模(亿)":"remain_scale","到期收益率(%)":"ytm","年化波动率":"vol","均价":"ma","乖离率":"c_vs_ma","PREM_NOW":"prem_now","DBL_LOW":"dbl_low","BOND_FLOOR":"bond_floor","BOND_PREM":"bond_prem","ISSUE_SCALE":"issue_scale","PREV_CLOSE":"prev_close","AMOUNT_NOW":"amount_now","VOLUME_NOW":"volume_now","CONV_VAL":"conv_val","CHG_PCT":"chg_pct","TURNOVER_NOW":"turnover_now","LIST_DAYS":"list_days","REMAIN_Y":"remain_y","REDEEM_RATIO":"redeem_ratio","ZT_FLAG":"zt_flag","DT_FLAG":"dt_flag","REMAIN_SCALE":"remain_scale","YTM":"ytm","C_VS_MA":"c_vs_ma","涨跌幅(当日)":"chg_pct","发行规模":"issue_scale","成交额当日":"amount_now","成交量当日":"volume_now","当日涨跌幅":"chg_pct","当日换手率":"turnover_now","到期收益率":"ytm","剩余规模":"remain_scale"}};
  var FIELDS_HEAD = [{"id":"close","cn":"后复权收盘价","cat":"price","win":null,"help":"当日后复权收盘价（轮动引擎主口径）"},{"id":"rawclose","cn":"未复权收盘价","cat":"price","win":null,"help":"当日未复权收盘价（真实成交口径）"},{"id":"open","cn":"后复权开盘价","cat":"price","win":null,"help":"当日开盘价"},{"id":"high","cn":"后复权最高价","cat":"price","win":null,"help":"当日最高价"},{"id":"low","cn":"后复权最低价","cat":"price","win":null,"help":"当日最低价"}];
  var FIELDS_MID = [{"id":"volume","cn":"成交量","cat":"price","win":[20],"help":"N 日平均成交量（手）"},{"id":"amount","cn":"成交额","cat":"price","win":[20],"help":"N 日平均成交额"},{"id":"turnover","cn":"换手率","cat":"price","win":[20],"help":"N 日换手率均值（%）"},{"id":"roc","cn":"ROC","cat":"price","win":[20],"expr":"ROC(后复权收盘价,20)","help":"N 日涨幅 = 今收 ÷ N 个交易日前收 − 1；写法 ROC(X,N)"},{"id":"nav_roc","cn":"净值涨幅","cat":"price","win":[20],"legacy":true,"help":"（旧写法）请改用 ROC(单位净值,N)","expr":"ROC(单位净值,20)"},{"id":"premium","cn":"溢价率均值","cat":"price","win":[20],"help":"N 日平均折溢价率（小数，负=折价）"},{"id":"vol","cn":"收益波动率","cat":"tech","win":[20],"expr":"VOL(后复权收盘价,20)","help":"N 日收益波动率（默认20日）"},{"id":"bias","cn":"乖离率","cat":"tech","win":[20],"expr":"BIAS(后复权收盘价,20)","help":"收盘价相对 N 日均线（默认20日，BIAS）"},{"id":"ma","cn":"N日均线","cat":"tech","win":[20],"expr":"MA(后复权收盘价,20)","help":"N 日均线值（默认20日）"}];
  var FIELDS_TECH_COMMON = [{"id":"macd_dif","cn":"MACD_DIF","cat":"tech","win":[12,26,9],"help":"DIF = EMA(收盘,12) − EMA(收盘,26)；参数 快线/慢线/信号。金叉写 MACD_DIF(12,26,9) − MACD_DEA(12,26,9) > 0"},{"id":"macd_dea","cn":"MACD_DEA","cat":"tech","win":[12,26,9],"help":"DEA = EMA(DIF,9)；收盘价站上长线写 close − MACD_DEA(12,26,9) > 0"},{"id":"macd_bar","cn":"MACD","cat":"tech","win":[12,26,9],"help":"柱 = DIF − DEA（不乘2）；参数 快/慢/信号"},{"id":"kdj_rsv","cn":"KDJ_RSV","cat":"tech","win":[9,3,3],"help":"RSV = (收盘 − N日最低) ÷ (N日最高 − N日最低) × 100；参数 RSV窗口/K平滑/D平滑"},{"id":"kdj_k","cn":"KDJ_K","cat":"tech","win":[9,3,3],"help":"K = (RSV + (M1−1)×前K) ÷ M1"},{"id":"kdj_d","cn":"KDJ_D","cat":"tech","win":[9,3,3],"help":"D = (K + (M2−1)×前D) ÷ M2"},{"id":"kdj_j","cn":"KDJ_J","cat":"tech","win":[9,3,3],"help":"J = 3K − 2D；超卖常写 KDJ_J(9,3,3) < 0"},{"id":"boll_up","cn":"布林带上线","cat":"tech","win":[20,2],"help":"上轨 = MA_N + K×σ；参数 均线窗口/σ倍数"},{"id":"boll_mid","cn":"布林带中线","cat":"tech","win":[20,2],"help":"中轨 = MA_N（σ倍数不参与此项）"},{"id":"boll_dn","cn":"布林带下线","cat":"tech","win":[20,2],"help":"下轨 = MA_N − K×σ；跌破下轨写 close − 布林带下线(20,2) < 0"}];
  var FIELDS_TAIL = [{"id":"atr","cn":"ATR","cat":"tech","win":[20],"help":"ATR÷收盘价（20日真实波幅相对值）"},{"id":"slope_r2","cn":"斜率动量","cat":"tech","win":[25],"help":"线性回归斜率×R²（默认25日）"},{"id":"wslope_r2","cn":"加权斜率动量","cat":"tech","win":[25],"help":"加权回归斜率×R²（默认25日）"},{"id":"r2","cn":"R²阈值","cat":"tech","win":[25],"help":"对数收盘价回归 R²（默认25日）"},{"id":"risk_adj","cn":"风险调整动量","cat":"tech","win":[60],"help":"年化斜率÷波动率（默认60日）"},{"id":"amplitude","cn":"日内振幅","cat":"tech","win":[20],"help":"(最高-最低)/最低（默认20日）"},{"id":"position","cn":"日内位置","cat":"tech","win":[20],"help":"(收盘-最低)/(最高-最低)（默认20日）"},{"id":"rsi","cn":"RSI","cat":"tech","win":[14],"help":"相对强弱指标（默认14日）"},{"id":"vol_ratio","cn":"放量比","cat":"tech","win":[20,60],"help":"近N日均量÷M日前M日均量（默认20/60）"},{"id":"rsrs","cn":"RSRS","cat":"tech","win":[20],"help":"N日RSRS：N日最高价对最低价OLS回归斜率"},{"id":"c_vs_ma_lag","cn":"收盘vs前均线","cat":"tech","win":[5,20],"help":"收盘价相对 N 日前 M 日均线（默认5/20）"},{"id":"ma_vs_ma","cn":"均线vs均线","cat":"tech","win":[20,60],"help":"近N日均线相对近M日均线（默认20/60）"},{"id":"ma_vs_ma_lag","cn":"均线vs前均线","cat":"tech","win":[20,5,20],"help":"近N日均线相对 M 日前 O 日均线（默认20/5/20）"},{"id":"ma_lag","cn":"N日前均线","cat":"tech","win":[5,20],"help":"N 日前 M 日均线（默认5/20）"},{"id":"nav","cn":"单位净值","cat":"price","win":null,"help":"基金官方公布单位净值"},{"id":"avg_corr","cn":"平均相关度","cat":"tech","win":[120],"help":"【截面因子】与当期候选池内其余标的近N日日收益的皮尔逊相关系数均值（默认120日）；值越低越不合群、越利于分散。需池子≥8只且持仓≥2只才有意义"}];
  // v0.9922：CB 字段表对齐因子管理面板（KIND_CAT.base / KIND_CAT.hist），
  // 29 项在 cb/* 的 factorValue 里全有 case；ETF 字段表保持原样。
  var FIELDS_CB_BASE = [{"id":"prem_now","cn":"转股溢价率","cat":"base","win":null,"help":"当日转股溢价率（%）= 价格÷转股价值 − 1；越低股性越强"},{"id":"close","cn":"收盘价","cat":"base","win":null,"help":"当日收盘价（可转债不除权，即原始成交价）"},{"id":"dbl_low","cn":"双低","cat":"base","win":null,"help":"双低 = 收盘价 + 转股溢价率（%）；越小越便宜"},{"id":"bond_floor","cn":"纯债价值","cat":"base","win":null,"help":"债底：未来现金流按同等级企业债收益率贴现"},{"id":"bond_prem","cn":"纯债溢价率","cat":"base","win":null,"help":"价格相对债底的溢价（%）"},{"id":"issue_scale","cn":"发行规模(亿)","cat":"base","win":null,"help":"发行时实际发行规模（亿元），静态元数据","expr":"issue_scale"},{"id":"prev_close","cn":"前收盘价","cat":"base","win":null,"help":"前一交易日收盘价；窗口不生效"},{"id":"open","cn":"开盘价","cat":"base","win":null,"help":"当日开盘价"},{"id":"high","cn":"最高价","cat":"base","win":null,"help":"当日最高价"},{"id":"low","cn":"最低价","cat":"base","win":null,"help":"当日最低价"},{"id":"amount_now","cn":"成交额(万)","cat":"base","win":null,"help":"当日成交额（万元）；与历史因子「成交额」近N日均不同口径","expr":"amount_now"},{"id":"volume_now","cn":"成交量(手)","cat":"base","win":null,"help":"当日成交量（手）；与历史因子「成交量」近N日均不同口径","expr":"volume_now"},{"id":"conv_val","cn":"转股价值","cat":"base","win":null,"help":"转股价值 = 收盘价 ÷ (1 + 转股溢价率/100)"},{"id":"chg_pct","cn":"涨跌幅(当日)","cat":"base","win":null,"help":"当日涨跌幅 = 收盘价/前收盘价 − 1（小数，0.02 即 +2%）","expr":"chg_pct"},{"id":"turnover_now","cn":"换手率(当日)","cat":"base","win":null,"help":"当日换手率（%）；与历史因子「换手率」近N日均不同口径","expr":"turnover_now"},{"id":"list_days","cn":"上市天数","cat":"base","win":null,"help":"自上市日起的自然日天数；窗口不生效"},{"id":"remain_y","cn":"剩余年限","cat":"base","win":null,"help":"按发行条款计算的剩余年限；窗口不生效"},{"id":"redeem_ratio","cn":"强赎触发价比率","cat":"base","win":null,"help":"转股价值 ÷ 130；≥1 表示已达强赎触发价"},{"id":"zt_flag","cn":"当日涨停标记","cat":"base","win":null,"help":"收盘价触及涨停价 = 1，否则 0"},{"id":"dt_flag","cn":"当日跌停标记","cat":"base","win":null,"help":"收盘价触及跌停价 = 1，否则 0"},{"id":"remain_scale","cn":"剩余规模(亿)","cat":"base","win":null,"help":"未转股余额（亿元）；深沪两种口径合成","expr":"remain_scale"},{"id":"ytm","cn":"到期收益率(%)","cat":"base","win":null,"help":"税后到期收益率（%），按当日收盘价折现求 IRR","expr":"ytm"}];
  var FIELDS_CB_HIST = [{"id":"roc","cn":"涨跌幅","cat":"hist","win":null,"help":"近 N 日涨跌幅（面板历史因子，默认 20 日）"},{"id":"c_vs_ma","cn":"乖离率","cat":"hist","win":null,"help":"收盘价相对近 N 日均线的涨幅（BIAS，默认 20 日）"},{"id":"ma","cn":"均价","cat":"hist","win":null,"help":"近 N 日均线（默认 20 日）"},{"id":"volume","cn":"成交量","cat":"hist","win":null,"help":"近 N 日平均成交量（默认 20 日）"},{"id":"amount","cn":"成交额","cat":"hist","win":null,"help":"近 N 日平均成交额（默认 20 日）"},{"id":"turnover","cn":"换手率","cat":"hist","win":null,"help":"近 N 日平均换手率（%，默认 20 日）"},{"id":"vol","cn":"年化波动率","cat":"hist","win":null,"help":"近 N 日年化波动率（默认 60 日）"}];
  var FIELD_CATS = {
    etf: [["price", "行情字段"], ["tech", "技术字段"], ["pos", "持仓字段"]],
    cb:  [["base", "基础因子"], ["hist", "历史因子"], ["tech", "技术因子"], ["pos", "持仓字段"]]
  };
  var FUNCS_HEAD = [{"name":"REF","cn":"REF","help":"取 N 日前的值","args":2},{"name":"DELTA","cn":"Delta","help":"X - N日前X（差值）","args":2},{"name":"MA","cn":"MA","help":"N 日简单移动平均","args":2},{"name":"EMA","cn":"EMA","help":"N 日指数移动平均","args":2},{"name":"SMA","cn":"SMA","help":"递归移动平均：(X*M+前值*(N-M))/N","args":3},{"name":"WMA","cn":"WMA","help":"N 日加权移动平均（线性权重）","args":2},{"name":"DMA","cn":"DMA","help":"X 的 A 日动态移动平均","args":2},{"name":"SUM","cn":"SUM","help":"N 日累计求和","args":2},{"name":"PRODUCT","cn":"Product","help":"N 日连乘（累乘收益）","args":2},{"name":"MAX","cn":"MAX","help":"N 日最大值","args":2},{"name":"MIN","cn":"MIN","help":"N 日最小值","args":2},{"name":"STD","cn":"STD","help":"N 日总体标准差","args":2}];
  var SLOPE_ITEM = {"name":"SLOPE","cn":"SLOPE","help":"X 的 N 日线性回归斜率（OLS）；如 SLOPE(BIAS(后复权收盘价,90),25)","args":2};
  var FUNCS_MID = [{"name":"ABS","cn":"ABS","help":"绝对值","args":1},{"name":"ROC","cn":"ROC","help":"N 日涨幅：ROC(X,N)，必须写全两个参数，如 ROC(后复权收盘价,20)","args":2},{"name":"VOL","cn":"收益波动率","help":"N 日收益波动率：VOL(X,N)，必须写全两个参数，如 VOL(后复权收盘价,20)","args":2},{"name":"NAV_ROC","cn":"净值涨幅","legacy":true,"help":"（旧写法）请改用 ROC(单位净值,N)","args":2},{"name":"BIAS","cn":"乖离率","help":"乖离率：BIAS(后复权收盘价,N) 为收盘价相对 N 日均线（如 BIAS(后复权收盘价,20)）","args":2},{"name":"LOG","cn":"LOG","help":"自然对数 ln(X)","args":1},{"name":"IF","cn":"IF","help":"条件取值：IF(条件, 真值, 假值)。条件非 0 且非 NaN 时取真值，否则取假值；只求被选中的一支。如 IF(ROC(后复权收盘价,1)>0, 1, -1)","args":3},{"name":"CROSSOVER","cn":"CROSSOVER","help":"金叉：今日 A>B 且昨日 A<=B 返回 1，否则 0；任一侧为 NaN 返回 0。如 CROSSOVER(MA(后复权收盘价,5), MA(后复权收盘价,20))","args":2},{"name":"CROSSUNDER","cn":"CROSSUNDER","help":"死叉：今日 A<B 且昨日 A>=B 返回 1，否则 0；任一侧为 NaN 返回 0。如 CROSSUNDER(MA(后复权收盘价,5), MA(后复权收盘价,20))","args":2},{"name":"COUNTDAYS","cn":"COUNTDAYS","help":"最近 N 个交易日（含今日）中条件成立的天数；成立 = 值非 0 且非 NaN。如 COUNTDAYS(ROC(后复权收盘价,1)>0, 20)","args":2},{"name":"BARSLAST","cn":"BARSLAST","help":"距上次条件成立过了几根 K 线：今日成立返回 0；最近 N 天内从未成立返回 N。如 BARSLAST(ROC(后复权收盘价,1)>0, 20)","args":2}];
  var FUNCS_TECH_COMMON = [{"name":"macd_dif","cn":"MACD_DIF","fieldOnly":true,"help":"DIF(快,慢,信号)；如 MACD_DIF(12,26,9)","args":3},{"name":"macd_dea","cn":"MACD_DEA","fieldOnly":true,"help":"DEA(快,慢,信号)；如 MACD_DEA(12,26,9)","args":3},{"name":"macd_bar","cn":"MACD","fieldOnly":true,"help":"柱=DIF−DEA(快,慢,信号)；如 MACD(12,26,9)","args":3},{"name":"kdj_rsv","cn":"KDJ_RSV","fieldOnly":true,"help":"RSV(N,K平滑,D平滑)；如 KDJ_RSV(9,3,3)","args":3},{"name":"kdj_k","cn":"KDJ_K","fieldOnly":true,"help":"K(N,K平滑,D平滑)；如 KDJ_K(9,3,3)","args":3},{"name":"kdj_d","cn":"KDJ_D","fieldOnly":true,"help":"D(N,K平滑,D平滑)；如 KDJ_D(9,3,3)","args":3},{"name":"kdj_j","cn":"KDJ_J","fieldOnly":true,"help":"J=3K−2D(N,K平滑,D平滑)；如 KDJ_J(9,3,3)","args":3},{"name":"boll_up","cn":"布林带上线","fieldOnly":true,"help":"上轨(窗口,σ倍数)；如 布林带上线(20,2)","args":2},{"name":"boll_mid","cn":"布林带中线","fieldOnly":true,"help":"中轨(窗口,σ倍数)；如 布林带中线(20,2)","args":2},{"name":"boll_dn","cn":"布林带下线","fieldOnly":true,"help":"下轨(窗口,σ倍数)；如 布林带下线(20,2)","args":2}];
  var FUNCS_TAIL = [{"name":"ATR","cn":"ATR","fieldOnly":true,"help":"N 日 ATR÷收盘价；如 ATR(20)","args":1},{"name":"RSI","cn":"RSI","fieldOnly":true,"help":"N 日相对强弱指标；如 RSI(14)","args":1},{"name":"AMPLITUDE","cn":"日内振幅","fieldOnly":true,"help":"N 日振幅 (最高-最低)/最低；如 日内振幅(20)","args":1},{"name":"POSITION","cn":"日内位置","fieldOnly":true,"help":"N 日日内位置 (收盘-最低)/(最高-最低)；如 日内位置(20)","args":1},{"name":"SLOPE_R2","cn":"斜率动量","fieldOnly":true,"help":"线性回归斜率×R²；如 斜率动量(25)","args":1},{"name":"WSLOPE_R2","cn":"加权斜率动量","fieldOnly":true,"help":"加权回归斜率×R²；如 加权斜率动量(25)","args":1},{"name":"R2","cn":"R²阈值","fieldOnly":true,"help":"对数收盘价回归 R²；如 R²阈值(25)","args":1},{"name":"RISK_ADJ","cn":"风险调整动量","fieldOnly":true,"help":"年化斜率÷波动率；如 风险调整动量(60)","args":1},{"name":"VOL_RATIO","cn":"放量比","fieldOnly":true,"help":"近N日均量÷M日前M日均量；如 放量比(20,60)","args":2},{"name":"RSRS","cn":"RSRS","fieldOnly":true,"help":"N 日 RSRS：N 日最高价对最低价 OLS 回归斜率；如 RSRS(20)","args":1},{"name":"C_VS_MA_LAG","cn":"收盘vs前均线","fieldOnly":true,"help":"收盘价相对 N 日前 M 日均线；如 收盘vs前均线(5,20)","args":2},{"name":"MA_VS_MA","cn":"均线vs均线","fieldOnly":true,"help":"近N日均线相对近M日均线；如 均线vs均线(20,60)","args":2},{"name":"MA_VS_MA_LAG","cn":"均线vs前均线","fieldOnly":true,"help":"近N日均线相对 M 日前 O 日均线；如 均线vs前均线(20,5,20)","args":3},{"name":"MA_LAG","cn":"N日前均线","fieldOnly":true,"help":"N 日前 M 日均线；如 N日前均线(5,20)","args":2},{"name":"VOLUME","cn":"成交量","fieldOnly":true,"help":"N 日平均成交量；如 成交量(20)","args":1},{"name":"AMOUNT","cn":"成交额","fieldOnly":true,"help":"N 日平均成交额；如 成交额(20)","args":1},{"name":"TURNOVER","cn":"换手率","fieldOnly":true,"help":"N 日平均换手率；如 换手率(20)","args":1},{"name":"PREMIUM","cn":"溢价率均值","fieldOnly":true,"help":"N 日平均折溢价率；如 溢价率均值(20)","args":1},{"name":"AVG_CORR","cn":"平均相关度","fieldOnly":true,"help":"N 日平均相关度（截面因子，与候选池内其余标的的相关系数均值）；如 平均相关度(120)","args":1}];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function buildAlias(sys) {
    var a = {}, k;
    for (k in ALIAS_COMMON) a[k] = ALIAS_COMMON[k];
    for (k in ALIAS_EXTRA[sys]) a[k] = ALIAS_EXTRA[sys][k];
    return a;
  }
  var FIELDS_POS = [{"id":"is_holding","cn":"是否持仓","cat":"pos","win":null,"help":"当前是否持有该标的：持有=1，未持有=0。任意候选标的均可取值（不卖/买入附加条件用）"},{"id":"cur_weight","cn":"当前仓位","cat":"pos","win":null,"help":"当前目标权重（0~1）；未持有=0"},{"id":"cur_rank","cn":"当前排名","cat":"pos","win":null,"help":"本决策日综合得分排名（1-based）；候选池外=1e9。如 当前排名 <= 15"},{"id":"cooldown_left","cn":"冷却剩余","cat":"pos","win":null,"help":"距可再次买入还需几个交易日；无卖出记录或冷却已过=0。口径与 params.cooldown_days 一致"},{"id":"hold_days","cn":"持有天数","cat":"pos","win":null,"help":"当前持有的交易日数（决策日索引 − 建仓日索引）；未持仓=NaN。如 持有天数 < 5"},{"id":"buy_px","cn":"买入价","cat":"pos","win":null,"help":"本轮建仓成交价（后复权口径）；未持仓=NaN"},{"id":"buy_gain","cn":"买入后涨幅","cat":"pos","win":null,"help":"今收 ÷ 买入价 − 1（小数，与 ROC 同口径，非百分数）；未持仓=NaN"},{"id":"pos_hi","cn":"持仓最高价","cat":"pos","win":null,"help":"持仓期间最高价（每日 high 累计，无前视）；未持仓=NaN"},{"id":"buy_dd","cn":"买入后回撤","cat":"pos","win":null,"help":"(持仓最高价 − 今收) ÷ 持仓最高价（正数=从高点回落，小数）；未持仓=NaN"}];
  var POS_FIELD_IDS = {"is_holding":1,"cur_weight":1,"cur_rank":1,"cooldown_left":1,"hold_days":1,"buy_px":1,"buy_gain":1,"pos_hi":1,"buy_dd":1};

  // v0.9919：果仁网式分类（单一真源，四页共用）
  var FUNC_CATS = [["ref","日期回溯"],["ma","移动平均"],["stat","窗口统计"],["momentum","涨幅与乖离"],["regress","时序回归"],["math","数学函数"],["logic","逻辑与条件"],["cross","金叉死叉"],["date","日期统计"]];
  var FUNC_META = {"REF":["ref","引用"],"DELTA":["ref","差分"],"MA":["ma","简单移动平均"],"EMA":["ma","指数移动平均"],"SMA":["ma","平滑移动平均"],"WMA":["ma","加权移动平均"],"DMA":["ma","动态移动平均"],"SUM":["stat","求和"],"PRODUCT":["stat","连乘"],"MAX":["stat","最大值"],"MIN":["stat","最小值"],"STD":["stat","标准差"],"VOL":["stat","收益波动率"],"SLOPE":["regress","线性回归斜率"],"ABS":["math","绝对值"],"LOG":["math","自然对数"],"ROC":["momentum","N 日涨幅"],"BIAS":["momentum","乖离率"],"NAV_ROC":["legacy","净值涨幅（旧）"],"IF":["logic","条件取值"],"CROSSOVER":["cross","金叉"],"CROSSUNDER":["cross","死叉"],"COUNTDAYS":["date","满足天数"],"BARSLAST":["date","距上次触发"],"macd_dif":["tech","MACD DIF 线"],"macd_dea":["tech","MACD DEA 线"],"macd_bar":["tech","MACD 柱"],"kdj_rsv":["tech","KDJ RSV"],"kdj_k":["tech","KDJ K 值"],"kdj_d":["tech","KDJ D 值"],"kdj_j":["tech","KDJ J 值"],"boll_up":["tech","布林带上轨"],"boll_mid":["tech","布林带中轨"],"boll_dn":["tech","布林带下轨"],"ATR":["tech","真实波幅"],"RSI":["tech","相对强弱"],"AMPLITUDE":["tech","日内振幅"],"POSITION":["tech","日内位置"],"SLOPE_R2":["tech","斜率动量"],"WSLOPE_R2":["tech","加权斜率动量"],"R2":["tech","R² 阈值"],"RISK_ADJ":["tech","风险调整动量"],"VOL_RATIO":["tech","放量比"],"RSRS":["tech","阻力支撑相对强度"],"C_VS_MA_LAG":["tech","收盘 vs 前均线"],"MA_VS_MA":["tech","均线 vs 均线"],"MA_VS_MA_LAG":["tech","均线 vs 前均线"],"MA_LAG":["tech","N 日前均线"],"VOLUME":["tech","成交量"],"AMOUNT":["tech","成交额"],"TURNOVER":["tech","换手率"],"PREMIUM":["tech","溢价率均值"],"AVG_CORR":["tech","平均相关度"]};

  function buildFields(sys) {
    // v0.9922：CB 字段表 = 因子管理「基础因子」22 +「历史因子」7
    //           + 技术因子 10 细分（按 ETF）+ 持仓字段 9 = 48 项；
    //           ETF 维持 49 项原表。函数表仍四页共用，不分叉。
    if (sys === 'cb')
      return clone(FIELDS_CB_BASE).concat(clone(FIELDS_CB_HIST),
                   clone(FIELDS_TECH_COMMON), clone(FIELDS_POS));
    return FIELDS_HEAD.concat(clone(FIELDS_MID), clone(FIELDS_TECH_COMMON),
                               clone(FIELDS_POS), FIELDS_TAIL);
  }
  function buildFuncs(sys) {
    return FUNCS_HEAD.concat([SLOPE_ITEM], FUNCS_MID,
                             clone(FUNCS_TECH_COMMON), FUNCS_TAIL);
  }


  window.WufuExprLib = {
    create: function (profile) {
      if (!/^(etf|cb)-(tool|index)$/.test(profile))
        throw new Error('WufuExpr: 未知 profile "' + profile + '"');
      var sys = (profile.indexOf('etf') === 0) ? 'etf' : 'cb';
    // 中文别名 → 规范 id（字段/函数）；英文 id 原样保留可解析
      var CN_ALIAS = buildAlias(sys);
    function canonId(v) { return CN_ALIAS[v] || v.toLowerCase(); }
    function tokenize(src) {
      var s = String(src).replace(/\s+/g, ''), out = [], i = 0;
      while (i < s.length) {
        var ch = s[i];
        if (/[0-9.]/.test(ch)) {
          var j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++;
          out.push({ t: 'num', v: parseFloat(s.slice(i, j)) }); i = j; continue;
        }
        if (/[a-zA-Z_一-鿿²]/.test(ch)) {
          var k = i; while (k < s.length && /[a-zA-Z0-9_一-鿿²]/.test(s[k])) k++;
          out.push({ t: 'id', v: s.slice(i, k) }); i = k; continue;
        }
        var two = s.slice(i, i + 2);
        if (two === '>=' || two === '<=' || two === '==' || two === '!=' || two === '&&' || two === '||') {
          out.push({ t: 'op', v: two }); i += 2; continue;
        }
        if ('+-*/()><!,'.indexOf(ch) >= 0) { out.push({ t: 'op', v: ch }); i++; continue; }
        throw new Error('表达式不合法：无法识别字符 "' + ch + '"');
      }
      return out;
    }
    function Parser(toks) { this.t = toks; this.p = 0; }
    Parser.prototype.peek = function () { return this.t[this.p]; };
    Parser.prototype.next = function () { return this.t[this.p++]; };
    Parser.prototype.parse = function () { var n = this.parseOr(); if (this.p < this.t.length) throw new Error('表达式不合法：尾部多余 "' + (this.t[this.p].v) + '"'); return n; };
    Parser.prototype.parseOr = function () { var n = this.parseAnd(); while (this.peek() && this.peek().v === '||') { this.next(); var r = this.parseAnd(); n = { t: 'log', op: '||', l: n, r: r }; } return n; };
    Parser.prototype.parseAnd = function () { var n = this.parseCmp(); while (this.peek() && this.peek().v === '&&') { this.next(); var r = this.parseCmp(); n = { t: 'log', op: '&&', l: n, r: r }; } return n; };
    Parser.prototype.parseCmp = function () { var n = this.parseAdd(); while (this.peek() && ['>', '<', '>=', '<=', '==', '!='].indexOf(this.peek().v) >= 0) { var op = this.next().v; var r = this.parseAdd(); n = { t: 'cmp', op: op, l: n, r: r }; } return n; };
    Parser.prototype.parseAdd = function () { var n = this.parseMul(); while (this.peek() && (this.peek().v === '+' || this.peek().v === '-')) { var op = this.next().v; var r = this.parseMul(); n = { t: 'bin', op: op, l: n, r: r }; } return n; };
    Parser.prototype.parseMul = function () { var n = this.parseUnary(); while (this.peek() && (this.peek().v === '*' || this.peek().v === '/')) { var op = this.next().v; var r = this.parseUnary(); n = { t: 'bin', op: op, l: n, r: r }; } return n; };
    Parser.prototype.parseUnary = function () { if (this.peek() && this.peek().v === '!') { this.next(); return { t: 'not', e: this.parseUnary() }; } if (this.peek() && this.peek().v === '-') { this.next(); return { t: 'neg', e: this.parseUnary() }; } return this.parsePrimary(); };
    Parser.prototype.parsePrimary = function () {
      var tk = this.next(); if (!tk) throw new Error('表达式不合法：意外结束');
      if (tk.t === 'num') return { t: 'num', v: tk.v };
      if (tk.t === 'id') {
        var canon = canonId(tk.v);
        if (this.peek() && this.peek().v === '(') {
          this.next(); var args = [];
          if (!(this.peek() && this.peek().v === ')')) {
            args.push(this.parseOr());
            while (this.peek() && this.peek().v === ',') { this.next(); args.push(this.parseOr()); }
          }
          if (!this.peek() || this.peek().v !== ')') throw new Error('表达式不合法：函数 "' + tk.v + '" 缺少右括号 )');
          this.next();
          return { t: 'call', name: canon, args: args };
        }
        return { t: 'ref', v: canon };
      }
      if (tk.v === '(') { var n = this.parseOr(); this.next(); return n; }
      throw new Error('表达式不合法：意外符号 "' + tk.v + '"');
    };
    function truthy(v) { return !(v == null || isNaN(v)) && !!v; }
    // ctx.field(id) -> 标量；ctx.call(name, argsAst) -> 数值；ctx.evalNum(ast) 供函数递归求值参数
    function evalNum(node, ctx) {
      if (node.t === 'num') return node.v;
      if (node.t === 'ref') { var v = ctx.field(node.v); return (v == null || isNaN(v)) ? NaN : v; }
      if (node.t === 'call') return ctx.call(node.name, node.args);
      if (node.t === 'neg') return -evalNum(node.e, ctx);
      if (node.t === 'bin') { var a = evalNum(node.l, ctx), b = evalNum(node.r, ctx); if (isNaN(a) || isNaN(b)) return NaN;
        if (node.op === '+') return a + b; if (node.op === '-') return a - b; if (node.op === '*') return a * b; if (node.op === '/') return b === 0 ? NaN : a / b; }
      if (node.t === 'cmp') { var a2 = evalNum(node.l, ctx), b2 = evalNum(node.r, ctx); if (isNaN(a2) || isNaN(b2)) return 0;
        if (node.op === '>') return a2 > b2 ? 1 : 0; if (node.op === '<') return a2 < b2 ? 1 : 0; if (node.op === '>=') return a2 >= b2 ? 1 : 0; if (node.op === '<=') return a2 <= b2 ? 1 : 0; if (node.op === '==') return a2 === b2 ? 1 : 0; if (node.op === '!=') return a2 !== b2 ? 1 : 0; }
      if (node.t === 'log') { if (node.op === '&&') return (truthy(evalNum(node.l, ctx)) && truthy(evalNum(node.r, ctx))) ? 1 : 0; return (truthy(evalNum(node.l, ctx)) || truthy(evalNum(node.r, ctx))) ? 1 : 0; }
      if (node.t === 'not') return truthy(evalNum(node.e, ctx)) ? 0 : 1;
      return NaN;
    }
      var FIELDS = buildFields(sys);
      var FUNCS = buildFuncs(sys);
      // v0.9920：只有函数栏用英文 id；字段栏按钮维持中文 f.cn（见契约 §21）。
      FUNCS.forEach(function (f) {
        var m = FUNC_META[f.name] || ['tech', f.cn];
        f.cat = m[0]; f.zh = m[1];
      });
    function validate(ast, fields, funcs) {
      var fset = {}, aset = {};
      fields.forEach(function (f) { fset[f.id] = 1; });
      funcs.forEach(function (f) { aset[f.name.toLowerCase()] = { n: f.args, fo: !!f.fieldOnly }; });
      (function walk(n) {
        if (!n || typeof n !== 'object') return;
        if (n.t === 'ref') { if (!fset[n.v]) throw new Error('表达式不合法：未识别字段 "' + n.v + '"'); return; }
        if (n.t === 'call') {
          var a = aset[n.name];
          if (!a) throw new Error('表达式不合法：未识别函数 "' + n.name + '"');
          // v0.9914：取消省略模式。非窗口白名单函数必须恰好传满声明的参数个数；
          // 漏写（或多写）一律报错，不再自动补 close / 不再用默认窗口兜底。
          if (!a.fo && n.args.length !== a.n)
            throw new Error('表达式不合法：函数 "' + n.name + '" 需要 ' + a.n + ' 个参数，实际 ' + n.args.length
              + ' 个；请写全「序列, 窗口」，如 ROC(后复权收盘价,20)');
          if (a.fo && (n.args.length < 1 || n.args.length > a.n))
            throw new Error('表达式不合法：函数 "' + n.name + '" 需要 1~' + a.n + ' 个参数，实际 ' + n.args.length + ' 个');
          n.args.forEach(walk); return;
        }
        for (var k in n) { if (n[k] && typeof n[k] === 'object') walk(n[k]); }
      })(ast);
    }
    return {
      compile: function (src) { var toks = tokenize(src); var p = new Parser(toks); var ast = p.parse(); validate(ast, FIELDS, FUNCS); return ast; },
      evalNum: function (ast, ctx) { return evalNum(ast, ctx); },
      evalBool: function (ast, ctx) { return truthy(evalNum(ast, ctx)); },
      FIELDS: FIELDS, FUNCS: FUNCS, POS_FIELD_IDS: POS_FIELD_IDS,
      FUNC_CATS: FUNC_CATS,
      FIELD_CATS: FIELD_CATS[sys] || FIELD_CATS.etf,
      ALLOWED: '字段(' + FIELDS.length + ')：' + FIELDS.map(function (f) { return f.cn; }).join('/') + '；函数(' + FUNCS.length + ')：' + FUNCS.map(function (f) { return f.name; }).join('/')
    };
    },
    PROFILES: ['etf-tool', 'etf-index', 'cb-tool', 'cb-index']
  };
})();
