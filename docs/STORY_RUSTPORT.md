# Rustport 主线：Velma 的小黑本（大纲 v0.1）

正式主线的第一稿大纲，用来替换现在的演示剧情（`config/plot.ts`、`config/story.ts` 里标着 ⚠ DEMO 的部分）。
**这里还是讨论稿**：人物、节拍、数字都可以改，定下来再写进配置。

现行的剧情系统（章节、目标、邮件、电话、心里话、妻子聊天、人情、Crossroads、结局演出）见
[GAME_DESIGN.md](GAME_DESIGN.md)。下面每个节拍都注明用哪种载体实现：**信**（Vmail 剧情邮件）、**电话**、
**心里话**、**短信**（妻子聊天的 beat）、**报纸**（Herald 文章）。

## 0. 已定 / 暂定

| | 内容 | 状态 |
|---|---|---|
| 主线脊柱 | Velma 的小黑本：她没有退休，是跑了；留下的不只是生意，还有本子和本子里的所有旧账 | ✔ 已定（2026-12-14） |
| 范围 | Rustport 是一个完整的故事，三章 + Crossroads | ✔ 已定 |
| 主角和 Velma | 她是主角母亲的老朋友，看着他长大，叫她 “Aunt Velma”。他丢了 Nimbus 的工作后去找她借钱，她给了他这门生意 | 暂定 |
| 篇幅 | 一个账单月：第 1–28 天左右。高潮正好撞上房贷的违约通知（第 26 天到期） | 暂定 |
| Lumen 和 Countess | 先从主线里拿出来，停在本子里一个缩写 “C.” 上，留作以后的章节。Lumen 照常可以解锁、经营 | 暂定 |

## 1. 故事的底

主角是 Nimbus Labs 的前工程师。三个月前被裁，妻子不知道；她身体不好，儿子 Theo 两岁，房子在
Harbor Hill 的 14 Gull Lane，背着房贷。积蓄见底时，他去找 Velma 借钱。

Velma 不借钱（“I don't lend, darling. Ask Sorrel how lending ends.”）。她把生意给了他：Unit 4B、Ruby，
招牌上已经刷好他的名字。然后她就“去了海边”。

**真相：**

- **小黑本**是 Velma 二十年的账：谁付了谁多少钱，哪个警察收了信封，哪个议员来过 Unit 4B，Sorrel
  的每一笔贷款和“从窗户掉下去的东西”。Rustport 能“安静”二十年，靠的就是这本子。
- **Velma 是 Calloway 的线人。** 她们说的 “understanding” 是：Velma 给 Calloway 递名字，Calloway 不碰
  她。Calloway 在办 Sorrel 的案子，Velma 本来要出庭作证，结果她“退休”了。
- **债比看上去大。** Velma 欠 Sorrel 的本金是 $40,000，抵押物就是这门生意，而生意现在在主角名下。
  第一章的 $1,500 只是这个月的利息。
- **第 41–48 页被撕掉了。** 那几页记的是 Calloway 六年里从 Sorrel 那里收的信封。Calloway 一直两头吃。
  Velma 撕下这几页当自己的保命符，走之前留给了 Ruby：“交给配得上这地方的人。”
- **Velma 根本没离开 Rustport。** 她躲在 Saltmarsh 的渔船上，等钱和机会真正走掉。

所以每个人都想要这本子，原因各不相同：

| 谁 | 想要什么 | 怕什么 |
|---|---|---|
| Sorrel | 拿回本子、烧掉，它是指控他的证据；顺便收回 Velma 的债 | 本子落到 Calloway 手里 |
| Calloway | 本子是她的案子（Velma 跑了，证人没了） | 第 41–48 页 |
| Nina | 十年一遇的新闻：“The Rustport Ledger” | 什么都不怕，这是她的问题 |
| Purdy | 他那一页消失 | 他那一页上报纸 |
| Ruby | 弄清楚你配不配得上这地方 | 变成下一个被留下的人 |

**Velma 为什么选他，两个答案同时成立：** 她爱这个孩子，他有难，她拉他一把；他也是个干干净净、谁都不认识
的人，正好接住本子，把所有的网都引到自己身上，让她脱身。她救了他，也把他放在了她原来站的位置上。

## 2. 日历

第 1 天是星期五。故事按目标推进，下面的天数是“大约什么时候发生”，用 `day` 条件做下限，不做硬性时刻表。

| 天 | 星期 | 主线 | 家里（已有） |
|---|---|---|---|
| 1 | 五 | 接手；Velma 的信；第一夜 | 第一次家用（$550） |
| 2 | 六 | Ruby 交出本子；Sorrel 的利息信 | |
| 3 | 日 | Calloway 的咖啡；她问起“文件” | 晚饭电话 |
| 4–5 | | 发现缺页 → 第一章结束 | |
| 6–16 | | 第二章：几张网收紧，Ruby 的两段话 | 第 8、15 天家用；房贷第 12 天到期，医保第 18 天 |
| 17 | | Herald：“WHERE IS VELMA ROUSSEAU?” → 第三章 | |
| 19–21 | | 各方开价；Velma 从 Ferry Point 打电话 | 房贷第一次催缴第 19 天到期 |
| 22 | 五 | Sorrel 的期限：午夜，Pier Nine | 车贷第 23 天 |
| 22–25 | | Crossroads → 最后一天 → 结局 | 违约通知第 26 天到期，之后可能被收房 |

## 3. 第一章 Your Name on Steel（约第 1–5 天）

**✔ 已写进配置（2026-12-14）。** 实际做法和下表的差别：
- Ruby 的信在第 2 天 08:00 之后、接过第一个客人、Ruby 还在时到（`ruby-book`），1 天内不回就自动选“谢谢”。问“她还说了什么”会多一封回信（`ruby-velma-said`）：*Don't read it in bed, and be nice to you. I'm still deciding about the second one.*
- 回信 3 小时后读本子（心里话 `the-book`）。缺页有两个版本：Calloway 的信到了就是 `torn-pages-calloway`；否则第 4 天 20:00 以后，由 Sorrel 的信引出 `torn-pages`。
- 目标 “Go through the book Velma left you” 在 Ruby 没交出本子就离开时算失败，章节照常往下走。
- 实测（一局新游戏，见过 Calloway、付了利息）：第 4 天早上第一章结束。

题词沿用：*Down by the docks, I saw your name, painted on steel, half-rusted frame*

**目标：** 回 Velma 的信 · 接第一个客人 · 处理 Sorrel 的利息（付或不付）· 读 Velma 的本子 ·（可选）见 Calloway

| 时间 / 触发 | 载体 | 内容 | 选择与影响 |
|---|---|---|---|
| 第 1 天 15:00 | 心里话 `intro`（改） | 加一句：*I came to her for a loan. She gave me this.* | |
| 第 1 天 15:00 | 信 `prologue`（改写） | Velma 提到他来借钱那天；钥匙、Unit 4B（14 Dockside Row）、Ruby；“过完第一夜，Ruby 有样东西给你”；Sorrel；*Kiss {kid} for me.*（她认识他的家人） | 沿用：道谢 / 问 Sorrel 是谁 |
| 第 2 天上午，接过第一个客人后 | 信（新，来自 Ruby） | *Something from V.* 附件是本子的照片。Ruby 的第一次出场 | “她还说了什么？”（Ruby 信任 +）/ 只说谢谢 |
| 第 2 天 11:00 | 信 `sorrel-debt`（小改） | $1,500 改称 “this month's interest on Madame Rousseau's account”：暗示后面还有本金 | 沿用：付 / 不付 / 顶回去 |
| 第 3 天 10:00 | 信 `calloway`（沿用） | 约咖啡 | 沿用 |
| 见过 Calloway 18 小时后 | 信 `calloway-after`（改写） | 加一段：“Velma 留了笔记。找到了交给我，别读。” | |
| 读本子（Ruby 的信到后几小时） | 心里话（新） | *Twenty years of Rustport in Velma's handwriting.*…；如果 Calloway 问过文件：*Calloway asked about papers. I went back through the book.* | 设 `book-read` |
| 第一章最后一拍 | 心里话（新） | *Pages 41 to 48 are gone. Torn out neatly, close to the spine.* | 章节结束的钩子 |

家里照常：第 1 天的家用、第 3 天的晚饭电话。

## 4. 第二章 Torn Nets（约第 6–16 天）

题词沿用：*Casting torn nets, who'll take the bait?*

**目标：** 两个场所 · Rustport 声望 40 · 弄清 Velma 欠了 Sorrel 什么 ·（可选）拿到撕掉的那几页 ·（可选）接受 Herald 采访

“和 Sorrel 了结”不再是第二章的目标：Sorrel 的事要拖到第三章的高潮。

### Velma

| 触发 | 载体 | 内容 |
|---|---|---|
| 第二章开始 | 信 `ch2-velma`（改写） | 回避本子的事：*If the book frightens you, burn it.* 附一张明信片照片 |
| 收到后 | 心里话（新） | *The postcard's stamped Ferry Point sorting office. That's a long way from any beach.*（埋线：她没走） |

### Sorrel：本金

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| 第二章 8 小时后 | 信（新）`sorrel-principal` | 本金 $40,000，抵押物是生意。“我可以一分不要，换她留给你的一样东西：一本书。” 第一章没付利息的话，语气是最后通牒，金额加上 $2,500 | ① 说没有什么书（信任 −，他会去查）② 拖着：“让我想想”（第三章的期限由此而来）③ 现金够 $40,000 时：一次还清（他收下钱，然后说 *The debt was hers. The book is mine.*：钱不是重点）④ 如果付过利息：沿用合伙提议（$5,000 无息借款，账目“灵活”） |
| 合伙后又给 Calloway 递了料 | 信 `sorrel-betrayal`（沿用） | | |
| 第一章没付、第二章也不付 | 沿用开战线 | 砸场所 → 码头电话 → The Harbor | |

### Calloway

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| 见过她，第二章 30 小时后 | 信 `calloway-ask`（改写） | 她的案子：Velma 本来要作证，然后“退休”了。“本子就是我的案子。” | ① 给她几页 Sorrel 的（`informant`，Sorrel 信任 −）② 说什么都没有 ③ “我能得到什么？”（她的“提前打招呼”人情变便宜） |
| 热度 60 | 电话 `calloway-courtesy`（沿用） | | |

### Nina

| 触发 | 载体 | 内容 |
|---|---|---|
| 两个场所 | 信 `herald-interview`（小改） | 采访里她顺口问：*Off the record — did Velma really retire?* |
| 采访后 3 天，或第 12 天 | 信（新）`nina-velma` | *Velma Rousseau never boarded anything. No flight, no ship, no train.* 她想和你交换消息 |

### Purdy：反过来的勒索

演示剧情里 Purdy 向你要“竞选捐款”。正式剧情里他在本子里，所以是他怕你。

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| 第 10 天后，或 Nina 的信到了以后 | 信（新）`purdy-nervous` | *I understand you've inherited certain papers.* 他出 $8,000 买他那一页 | ① 卖给他（现金，他欠你人情）② 留着（他怕你，City Hall 对你客气；Going Legit 的前提）③ 捅给 Nina（沿用曝光线） |

### Ruby：唯一知道 Velma 怎么走的人

Ruby 第一次成为剧情人物，有自己的信任值（见第 8 节）。她的两段话由信任解锁：

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| Ruby 信任 ≥ 40 | 信（新）`ruby-ferry` | *She didn't go to any beach. I drove her to Ferry Point at three in the morning. One bag.* | |
| Ruby 信任 ≥ 60，且上一封已到 | 信（新）`ruby-pages` | *She left these with me. She said give them to whoever deserves the place. I'm still deciding if that's you.* | ① 请她交给你（信任够就给）② 让她留着（信任 +，过几天她自己交给你）③ 逼她（信任大跌，士气大跌，她可能辞职） |
| 拿到那几页 | 心里话（新） | 反转：*R.C. Every month for six years. Sorrel's envelopes.* *Calloway doesn't want the book. She wants these eight pages gone.* | 设 `has-pages` |
| Ruby 辞职或被开除 | 心里话（新） | *Ruby's gone. So are pages 41 to 48.* | 设 `ruby-gone`，可选目标失败 |

没拿到那几页也能往下玩，只是第三章你**不知道** Calloway 是脏的：信她就可能变成 Fall Guy。

### 家里：网撒到了 Harbor Hill

| 触发 | 载体 | 内容 |
|---|---|---|
| 收到 `sorrel-principal` 并且没答应 | 短信（新）`pickup-man` | *A man asked for you at pickup today. Said he's an old friend from Nimbus. Nice suit. Weird smile.* 怀疑 + |
| 之后 | 心里话（新） | *Sorrel doesn't break windows on Harbor Hill. He doesn't need to.* |

### 第二章结尾

第 16 天前后（目标完成后），Herald 头版（**报纸**）：*WHERE IS VELMA ROUSSEAU?*：Nina 的报道让全城都知道本子存在，
而且在你手里。第三章开始。

## 5. 第三章 Pier Nine（约第 17–25 天）

题词：取主题曲 Pre-chorus 3 的原句（death knocks twice…）。

**目标：** 听到 Sorrel 的条件 · 听到 Calloway 的交易 ·（可选）找到 Velma ·（可选）听 Nina 的提议
→ 全部完成后进入 **Crossroads**：决定本子的去向。

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| 第三章开始 | 心里话（新） | *Now everyone knows.* | |
| 第三章开始 | 信（新）`sorrel-ultimatum`（第一次敲门） | *The book. Pier Nine, Friday, midnight. Or we discuss Gull Lane.* | 只是通知，选择在 Crossroads |
| 第三章 12 小时后，见过 Calloway | 电话 `calloway-deal`（改写） | 把本子交给她，她保你的名字不出现：*You have my word.* | ① 成交 ② 我不当线人 ③ **有 `has-pages` 才有**：*I've read pages 41 to 48, Rhea.* 她沉默很久，交易变成真的保护（设 `calloway-cornered`） |
| 第 19 天后 | 电话（新）`velma-payphone` | Ferry Point 码头边的公用电话：*I never left, sweetheart.* 她躲在 Saltmarsh 的船上，要 $15,000 才能真正走掉 | ① 给钱（她真的走了，以后的明信片来自真的海边）② 告诉 Sorrel 她在哪（Sorrel 信任大涨，免掉一部分债；Velma 的下场只暗示）③ 告诉 Calloway（Velma 成了证人：作证路线更安全）④ 挂掉 |
| 读过 `nina-velma` | 信（新）`nina-offer` | 她要整本：*I'll run all of it.* 提醒你：最新几页里有你的名字，是 Velma 写的“继任者” | ① 先撕掉自己那页（像 Velma 一样；设 `tore-own-page`）② 不撕 |
| 留着 Purdy 那页 | 信（新）`purdy-bill` | 他的合法化法案差一票：用他那一页换他的票 | Going Legit 的前提 |
| 星期五午夜前还没选 | 第二次敲门 | Sorrel 动手：砸场所，热度 +；然后沿用码头电话（The Harbor） | |

### 可选的新机制：Sorrel 买下房贷

如果第三章开始时房贷已经逾期，Sorrel 来信：*I've taken the liberty of acquiring your mortgage from Harbor Hill Savings & Loan.*
之后的房贷催缴信改由 Sorrel & Sons 发出，违约通知变成他的信。主线和家庭线在这里合成一条：交出本子，他就把房贷还给你。
需要新代码（换房贷的收款人），可以放到最后做。

## 6. Crossroads：本子的去向

题词沿用（Bridge）：*Every broken thing here learns to keep time*

出口的标签从“站谁一边”改成“本子给谁”。双面人生和末班车的出口不动。

| 出口 | 解锁条件（草案） | 结局 |
|---|---|---|
| 星期五去 Pier Nine，把本子交给 Sorrel | 没和 Sorrel 开战 | 当过线人（`informant`）或骗过他 → **The Harbor**；否则 → **& Sons**（新） |
| 交给 Calloway | 接了她的交易 | `calloway-cornered` 或她信任 ≥ 50 → **New Name**；否则 → **Fall Guy** |
| 交给 Nina | 读过 `nina-offer` | **The Whistleblower**（改写：The Rustport Ledger）；没撕自己那页 → 妻子从报纸上知道 |
| 留着，自己当下一个 Velma | 本子 + 那几页都在手里，3 个场所，现金 $60,000 | 热度 70 或被抓 2 次 → **Crown and Cuffs**；否则 → **The King of Rustport**（由 King of the City 改写） |
| 用 Purdy 那页换他的票 | 留着他那页，员工平均士气 70，3 个场所 | **Going Legit** |
| 把钥匙和本子交给 Ruby | Ruby 信任 ≥ 70，服务过 60 个客人 | **Passing the Keys**（她把那几页还给你，或烧掉） |
| 烧掉 | 总是可选 | **Lone Wolf**（改写：没人相信你真烧了） |
| 卖掉生意回家 | 沿用 | Clean Hands / The Second Phone |
| 告诉她一切 | 沿用 | Partners / Served |
| 末班车 | 沿用 | Walk Away |

## 7. 结局清单的变化

| 结局 | 处理 |
|---|---|
| The Whistleblower | 改写：Countess 换成 Rustport Ledger，倒下的是 Sorrel、Purdy、Calloway |
| The Countess's Favourite | **搁置**，留给以后的 Lumen 章节 |
| **& Sons**（新，帝国路线） | 交给 Sorrel 且他信你：他在油桶里烧掉本子，免了 Velma 的债。你成了 “Sorrel & Sons” 里的一个儿子。电脑结局：takeover → SORREL & SONS |
| Lone Wolf | 改写：烧掉本子；众人下场都是“他不信你真烧了” |
| King of the City → **The King of Rustport** | 改写：你成了新的 Velma，桌上放着本子。和歌名呼应 |
| Crown and Cuffs | 改写里的 Countess 部分 |
| New Name | 改写：指证的是 Sorrel；Velma 当证人时可以加一个变体 |
| Fall Guy | 从命运规则改成 “交给 Calloway” 出口的坏结果（命运规则可以保留） |
| Going Legit · Passing the Keys | 小改：加上 Purdy 那页、Ruby 的那几页 |
| 双面人生 4 个 · Walk Away · Busted · The Harbor · The House on Harbor Hill · Bankrupt | 基本不动，只换掉提到 Countess 的句子 |

结局总数仍是 18 个（新增 & Sons，搁置 Favourite）。

每个结局的众人下场要加上 **Ruby** 和 **Velma**：Velma 的下场取决于第三章那通电话（给了钱 / 出卖给 Sorrel / 交给 Calloway / 挂掉）。

## 8. 需要新写代码的部分

大部分是数据（邮件、电话、心里话、短信、出口和结局）。要动代码的只有这些：

1. **Ruby 是剧情人物**（✔ 已做）：加进 `CHARACTERS`，有信任值，上关系图。信任随她受的待遇变（`config/plot.ts`
   `COMPANION_TRUST`）：初值 25；每天早上她士气 ≥ 70 时 +2，≤ 35 时 −3；奖金（或至少同样多的银行转账）+5；
   加分成 +2；降分成 −8；被警察带走 −5。阈值还没用 `npm run simulate` 调过。
   她还在不在用条件 `{ works: 'ruby' }` 判断（不是标志位）。
2. **本子在 Casebook 里的一页**（可以后做）：先用日志和心里话表现，之后再做成能翻的本子，页上的名字随剧情解锁。
3. **Sorrel 买下房贷**（可选，见第 5 节）。
4. **出口的结局在星期五午夜上演**（可选）：Pier Nine 的出口现在会在黄昏上演，跟“午夜”对不上。

## 9. 顺手要修的不一致

- 结局里 Herald 的报道写 “Front Street”，Rustport 没有这条街；Unit 4B 在 14 Dockside Row。
- 家在 Harbor Hill，地图上没有这个区。Hillside（“Villas, hedges and long memories”）是富人区，不像背房贷的小家庭；
  Northgate（“Clerks, schools and Sunday lunches”）更像。待定：改区名，还是让 Harbor Hill 在地图外。
- `config/story.ts` 里的分节注释还是旧章名（The Keys / Sharks in the Harbor / Lumen Calling）。

## 10. 还没定的

- Velma 和主角的关系（暂定：母亲的老朋友）。
- 妻子的名字（现在还是空着）。
- Lumen 和 Countess 以后作为第四章，还是做成另一个故事。
- 第三章的题词原句。

## 11. 建议的实现顺序

1. ✔ 第一章：改写已有邮件 + Ruby 的信 + 本子的心里话 + Ruby 成为剧情人物。
2. 第二章：Sorrel 的本金、Purdy 反转、Nina 的线、Ruby 的两段话、`pickup-man` 短信。
3. 第三章 + Crossroads 出口 + 结局改写；移除第三章的 Lumen 节拍。
4. 可选机制：Casebook 的本子、Sorrel 买下房贷、午夜上演。

每一步都用 story map（`tools/story-map.html`）检查标志位有人写、有人读，再进游戏从头玩一遍。
