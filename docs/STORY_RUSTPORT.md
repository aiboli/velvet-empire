# Rustport 主线：Velma 的小黑本（大纲 v1）

正式主线的大纲。**三章、Crossroads 和全部结局都已写进游戏**（2026-12-20），演示剧情（Lumen、the Countess）已经移除，
原文留在 git 的 `0e45930`。每一章开头的 “✔ 已写进配置” 列出实际做法和表格的差别；两者不一致时，以配置为准。
人物、节拍、数字仍然都可以改。

现行的剧情系统（章节、目标、邮件、电话、心里话、妻子聊天、人情、Crossroads、结局演出）见
[GAME_DESIGN.md](GAME_DESIGN.md)。下面每个节拍都注明用哪种载体实现：**信**（Vmail 剧情邮件）、**电话**、
**心里话**、**短信**（妻子聊天的 beat）、**报纸**（Herald 文章）。

## 0. 已定 / 暂定

| | 内容 | 状态 |
|---|---|---|
| 主线脊柱 | Velma 的小黑本：她没有退休，是跑了；留下的不只是生意，还有本子和本子里的所有旧账 | ✔ 已定（2026-12-14） |
| 范围 | Rustport 是一个完整的故事，三章 + Crossroads | ✔ 已定 |
| 主角怎么入行 | 因为 Ruby：她宿醉时和客人起了冲突，他恰好路过帮了她。Velma 看在 Ruby 的份上把店和人脉给了他。**取代**“Velma 是他母亲的老朋友” | ✔ 已定（2026-12-16） |
| Ruby 和 Velma | 对玩家一直是谜；我们的底牌是**亏欠**（Velma 当线人时交出去的第一个名字是 Ruby 的亲人）。见第 1a 节 | ✔ 已定（2026-12-16） |
| 没人见过你 | 开局时见过主角真人的只有 **Ruby 和妻子**。隐藏支线：做地下生意的同时，别让业务网、关系网里的人见到真人，免得穿帮或引火上身。见第 1b 节 | ✔ 已定（2026-12-16） |
| 怎么让玩家知道 | 一开始不说，全部通过和 Ruby 的短信、剧情和邮件慢慢知道 | ✔ 已定（2026-12-16） |
| 篇幅 | 一个账单月：第 1–28 天左右。高潮正好撞上房贷的违约通知（第 26 天到期） | 暂定 |
| Lumen 和 Countess | 从主线里拿出来，停在本子里一个缩写 “C.” 上（解锁 Lumen 时的心里话），留作以后的章节。Lumen 照常可以解锁、经营 | ✔ 已做（2026-12-20） |

## 1. 故事的底

主角是 Nimbus Labs 的前工程师。三个月前被裁，妻子不知道；她身体不好，儿子 Theo 两岁，房子在
Harbor Hill 的 14 Gull Lane，背着房贷。积蓄见底时，他打了 Ruby 给他的号码，向 Velma 借钱。他们只通过电话，
Velma 从没见过他。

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
  Velma 撕下这几页，走之前留给了 Ruby：“交给配得上这地方的人。”（真正的原因见第 1a 节。）
- **Velma 根本没离开 Rustport。** 她躲在 Saltmarsh 的渔船上，等钱和机会真正走掉。

所以每个人都想要这本子，原因各不相同：

| 谁 | 想要什么 | 怕什么 |
|---|---|---|
| Sorrel | 拿回本子、烧掉，它是指控他的证据；顺便收回 Velma 的债 | 本子落到 Calloway 手里 |
| Calloway | 本子是她的案子（Velma 跑了，证人没了） | 第 41–48 页 |
| Nina | 十年一遇的新闻：“The Rustport Ledger” | 什么都不怕，这是她的问题 |
| Purdy | 他那一页消失 | 他那一页上报纸 |
| Ruby | 用第 41–48 页救她哥哥；弄清楚你是不是那个能托付的人 | 她报了你的名字，结果害了你 |

**Velma 为什么选他，两个答案同时成立：** Ruby 替他说了话，而 Velma 欠 Ruby 的，什么都肯答应；他也是个干干净净、
谁都没见过的人，正好接住本子，把所有的网都引到自己身上，让她脱身。

**Ruby 为什么报他的名字，也是两个答案：** 她在报恩，给一个走投无路的人一条路；她也在找替身，因为 Velma 本来要把店
给她，而她知道接手的人会被所有人盯上。

## 1a. Ruby 和 Velma

✔ 整节已定（2026-12-16）。

### Ruby

27 岁，22 岁入行。之前卖过船票、当过夜班酒保、做过酒店总机，看鞋就知道客人是什么人。说话短、干，真话放在
括号里（*I didn't read it. (I read some of it.)*）。和 Velma 一样只用一个字母签名：V. 和 R.。那天早上之后再没喝过酒，
从不提，让玩家自己发现。在主角手机里存成 “R. Plumbing”，和妻子的对话紧挨着。

**长相**（原型图，2026-12-16）：深棕色乱发，左脸颊一颗痣，金色圆耳环，黑色皮颈圈，锈红色夹克，肩上和背后都印着船锚。她是
**第一个有脸的角色**：头像只放在关系图里（`src/ui/portraits.ts`），手机里仍是一个字母，因为那是化名。原型图上写的是
“薇拉 Vera，24 岁”，游戏里沿用 Ruby、27 岁；图里举着酒杯的那张是那天早上之前的她。

### 六年前：四十台收音机

- Ruby 的哥哥 **Danny Tierney** 在 Pier Nine 上夜班。Sorrel 的小儿子 **Silvio** 带人撬了仓库，搬走四十台收音机，
  打伤了一个看守。
- Calloway 那时正盯着 Velma。Velma 要自保，交出了她的**第一个名字：Danny**。这就是她们的 “understanding” 的开头。
- Calloway 其实查到了 Silvio。Sorrel 送来**第一个信封**，案子就停在 Danny 身上：八年。
- 所以**第 41 页第一行的日期，就是 Danny 被捕的那天**。这八页能证明案子是买下来的，能救他出来。
- 一年后，Velma 找到在轮渡口卖票的 Ruby，给了她住处和工作，从没说过为什么。本子里每个月有一行没有解释的账：
  *D. — upriver — $200*。
- 城里那张旧告示 “Found: forty radios”（`config/bills.ts` `radios`）就是这桩案子。现成的伏笔。

### 那天早上（第 1 天之前约六周）

主角丢了工作，每天仍穿着西装假装上班，在 Rustport House 的大堂里耗时间。早上九点，宿醉的 Ruby 被一个客人拽着不放。
他没有上前，而是拿起大堂的内线电话，让前台找那位先生：*Your father's on the line.*（*Anyone in a suit that expensive
has a father to be scared of.*）客人脸一白，去接电话，只听见一句 *He's on his way over.*，线就断了。他走得很快。Ruby 回头，看见角落里一个陌生人放下听筒。

**除了 Ruby，没人知道是谁帮的忙。** 他靠一通电话就把麻烦变没了，人根本没露面。这正是后来整个生意的做法，也是
Velma 愿意听 Ruby 的原因。他把外套披给她，口袋里有他的 Nimbus 名片；她把 Velma 的号码给了他：*If you ever need anything.*

这件事有两个版本，分两次给：

1. **第一版**（凌晨四点的短信）：她喝多了，客人不让她走。
2. **第二版**（拿到缺页以后）：客人是 Silvio，所以“你父亲找你”才那么管用。他没认出她，却吹起当年有个傻子替他坐牢。她前一晚喝酒，是因为那天是
   Danny 被捕六周年。

### 谁知道什么

| | 那天早上 | 是她报的名字 | 缺页能救 Danny | **是 Velma 交出了 Danny** | 是爱还是还债 |
|---|---|---|---|---|---|
| 主角 | 一直知道，只用“那天早上”带过 | 第二章末 | 第三章 | **第三章，从 Calloway 嘴里**；没走到那一步的，Velma 在电话亭用第二枚硬币自己说出来（`velma-dime`） | 不知道 |
| Ruby | 知道 | 知道 | 读过那几页就知道 | **不知道**：她以为 Velma 是救她的人。本子里 *D.* 那一行让她起过疑心，她没敢往下想 | 不知道 |
| Velma | 知道 | 知道 | 知道，所以才留给她 | 知道，只说了一半：给了证据，没说是谁害的 | 不肯说 |

**核心困境：** 最后知道真相的是玩家，不是 Ruby。告诉她，还是像 Velma 一样替她决定什么该知道？他对妻子已经在这么做了。

### 误导和真线索

玩家应该先猜“母女”，再一步步发现不是。

| 指向“母女”（故意放的） | 指向“亏欠”（真的） |
|---|---|
| 两个人都用一个字母签名，都只带一个包走 | 本子里每月的 *D. — upriver — $200* |
| V 的信：*Be good to her, she's the best I ever had.* | “Found: forty radios” 的旧告示 |
| 问她 V 是谁，每次答案不同：*My landlady.* / *My boss.* / *My mother. (Kidding.)* | 4B 收到一封盖着监狱邮戳、寄给 “Miss R. Tierney” 的信 |
| 走的那天夜里，V 只让 Ruby 一个人送 | Nina 翻出的旧剪报：*PIER NINE MAN GETS EIGHT YEARS* |

## 1b. 没人见过你

开局时，整座城里见过他真人的只有两个女人：一个在家里，一个在 4B。两段对话在手机里紧挨着。其他人只认识招牌上的名字，
那是 Velma 替他起的，不是真名。✔ 整节已定（2026-12-16）。

**Velma 的第一条规矩**（`prologue`）：*I've never seen your face, darling. Keep it that way. It's the most valuable thing
you own.* 玩家会当成一句俏皮话。它不是目标，也没有进度条，直到第一次露脸付出代价才明白。

### 每次有人要见你

| 做法 | 好处 | 代价 |
|---|---|---|
| **亲自去** | 信任涨得最多，条件最好 | 这个人从此认得你：设 `seen-<人物>`，永远收不回 |
| **让 Ruby 去** | 你不露脸，事也办成了 | 对方记住的是 Ruby。她的信任每次 −，以后出事先找她 |
| **只打电话** | 谁都不露脸 | 信任涨得慢，有的条件拿不到 |

第二种才是这条支线的核心：**你的脸没人见过，是因为 Ruby 的脸谁都见过。** 她报了你的名字，让你替她站在前面；你每次
派她去，就又把她推了回来。

### 谁可能见到你

| 谁 | 什么时候 | 见过你 | 没见过你 |
|---|---|---|---|
| Calloway | 第 3 天的咖啡（`calloway`，已有） | 她能指认你。Fall Guy 里那句 *When the case needed a face, she gave them yours* 才成立 | 她手里只有一个名字，案子要靠别人的脸：Ruby 的 |
| Nina | 采访（`herald-interview`，已有） | 报上有照片，妻子会看到 | 报上写 *a voice on the telephone*，城里更好奇 |
| Sorrel | 合伙的晚饭；星期五的 Pier Nine | 最后通牒是 *Or we discuss Gull Lane* | 他手里只有外套口袋里那张名片上的真名（见下面的**名片**），靠它也找到了 Gull Lane；连名片都没拿到，才改成 *Or we discuss Miss Tierney* |
| Purdy | 他想当面买走那一页 | 在 Theo 的托儿所活动上，他会认出你 | 他一直不知道你是谁，所以一直怕 |
| Velma | 第三章，送钱到船上 | *So that's what you look like.* 她第一次也是最后一次见你 | 她到最后也没见过自己选的人 |

新招的员工和客人不算：都通过手机联系，接待客人的是员工。

### 两个世界靠近的时候

- **外套**（妻子短信，新，第 2–4 天）：*Where's your grey coat? It's freezing.* 玩家要撒谎。过几天 Ruby 说外套在她那儿，
  两条线第一次对上。
- **名片**（✔ 2026-12-23）：外套口袋里有一张他自己的 {company} 名片，印着真名。第二章不肯交本子、拖着 Sorrel 或开了战，
  满 24 小时后 4B 被人搜了一遍，只少了这张名片（Ruby 的短信 `ruby-4b`；Ruby 不在了就是心里话 `card-gone-alone`，设 `card-gone`）。
  Velma 在招牌上刷了另一个名字，就是为了谁都用不着这一个。
- **托儿所门口的人**（`pickup-man`）：他不知道你长什么样，手里只有名片，所以自称 *old friend from Nimbus*，还要问妻子：
  *He asked if I had a photo of you.* 名片没丢就不会发生。
- **声音**：Silvio 那天早上在电话里听过他说话。第三章 Sorrel 在电话里说：*My son says he knows your voice.* 脸藏住了，
  声音没有。
- **Ruby 遇见妻子**：只安排一次，在 Blue Anchor。她们互不认识，聊了几句天气。两个人都发短信告诉你今天遇到一个人。
  只有玩家知道发生了什么。

### 结局里怎么算

所有结局的最后加一行：**见过你的人**，列出名字。开局是两个。

- **The King of Rustport**，始终只有两个：Herald 头版登的是一个空白的画像框，*Nobody can describe him.*
- **Walk Away**，始终只有两个：没人能描述谁走了。最干净的离开。
- **Fall Guy**：只有 Calloway 见过你才会发生。没见过的话，她把 Ruby 交出去，而你安全。这应该比自己进去更难受。

## 2. 日历

第 1 天是星期五。故事按目标推进，下面的天数是“大约什么时候发生”，用 `day` 条件做下限，不做硬性时刻表。

| 天 | 星期 | 主线 | 家里（已有） |
|---|---|---|---|
| 1 | 五 | 接手；Velma 的信；第一夜 | 第一次家用（$550） |
| 2 | 六 | Ruby 交出本子；Sorrel 的利息信 | |
| 3 | 日 | Calloway 的咖啡；她问起“文件” | 晚饭电话 |
| 4–5 | | 发现缺页 → 第一章结束 | |
| 6–16 | | 第二章：几张网收紧，Ruby 的两段话 | 第 8、15 天家用；房贷第 12 天到期，医保第 18 天 |
| 16 早上 | 六 | Herald：“WHERE IS VELMA ROUSSEAU?” → 第三章 | |
| 19–21 | | 各方开价；Velma 从 Ferry Point 打电话 | 房贷第一次催缴第 19 天到期 |
| 22 | 五 | Sorrel 的期限：午夜，Pier Nine | 车贷第 23 天 |
| 22–25 | | Crossroads → 最后一天 → 结局 | 违约通知第 26 天到期，之后可能被收房 |

## 3. 第一章 Your Name on Steel（约第 1–5 天）

**✔ 已写进配置（2026-12-14）；Ruby 的短信、外套和“没人见过你”也已写进（2026-12-16）。** 实际做法和下表的差别：
- Ruby 有自己的对话（`config/ruby.ts`），从 11:00 到次日 04:00 醒着，接客或被拘时不发。第一章四段：`ruby-hello`（第 1 天 18:00）、`ruby-mornings`（第 2 天 15:00）、`ruby-v`（读过本子，第 2 天 20:00 以后）、`ruby-coat`（第 3 天 21:00）。
- 问她为什么替你说话，她说 *I liked your shoes. (She said you'd ask.)*，正好应了 V 的 *Don't ask her why, she'll lie.*
- 第一条真线索已经埋下：问她看了本子哪部分，她说 *The boring part. Somebody's two hundred a month.*
- 外套：妻子先问（`coat`，第 3 天 08:00）。三个回答里只有实话（*I gave it to someone who was cold.*）不涨怀疑。当晚 Ruby 提起外套时，会按你对妻子说了什么给出不同的回答。
- 喝咖啡有五个回答：亲自去（Calloway +20，设 `seen-calloway`）、让 Ruby 去（Calloway +10，Ruby −6，设 `sent-ruby-calloway`）、只打电话（+4，设 `phoned-calloway`，第 4 天 09:00 来电 `calloway-coffee`）、找律师、不回。前三个都设 `met-calloway`，目标改叫 “Come to terms with Detective Calloway”。界面上不提“露脸”这回事。
- 回信改到第 4 天 11:00（以前会在约好的九点之前就到）。让 Ruby 去时是另一封：*I'd know her anywhere now. I still wouldn't know you.*
- 新心里话：`velma-knows`（*I never told Velma I had a son.*）和 `seen-calloway`（*Velma told me to keep my face to myself. That lasted four days.*）。
- 旧存档：见过 Calloway 的算亲自去过；还没回的那封信，原来的三个回答照样有效。
- Ruby 的信在第 2 天 08:00 之后、接过第一个客人、Ruby 还在时到（`ruby-book`），1 天内不回就自动选“谢谢”。问“她还说了什么”会多一封回信（`ruby-velma-said`）：*Don't read it in bed, and be nice to you. I'm still deciding about the second one.*
- 回信 3 小时后读本子（心里话 `the-book`）。缺页有两个版本：Calloway 的信到了就是 `torn-pages-calloway`；否则第 4 天 20:00 以后，由 Sorrel 的信引出 `torn-pages`。
- Ruby 没交出本子就离开时，本子留在 4B 的架子上，他自己找到（心里话 `book-left`），目标照样能完成（2026-12-20 改；以前算失败）。
- 付了利息、和 Calloway 谈过：第 4 天 12:00 第一章结束（只打电话是 10:00）；不理她是第 4 天 21:00。没付利息的话，要等到第 5 天的期限过去。

题词沿用：*Down by the docks, I saw your name, painted on steel, half-rusted frame*

**目标：** 回 Velma 的信 · 接第一个客人 · 处理 Sorrel 的利息（付或不付）· 读 Velma 的本子 ·（可选）见 Calloway

| 时间 / 触发 | 载体 | 内容 | 选择与影响 |
|---|---|---|---|
| 第 1 天 15:00 | 心里话 `intro`（改） | 加一句：*I called her for a loan. She gave me this.* | |
| 第 1 天 15:00 | 信 `prologue`（**再改**） | *You came to me for a loan* 改成 *You called me*；删掉母亲那段，换成：*Ruby put in a word for you. Don't ask her why, she'll lie.* 加上第 1b 节的规矩；保留 *Kiss {kid} for me*：一个陌生人知道他儿子的名字，反而更瘆人 | |
| 第 1 天晚上 | 短信（新，Ruby） | 第一次发消息：*It's R. Don't save me as Ruby.* | |
| 第 3–5 天 | 短信（新，Ruby） | *(I still have your coat.)* 不解释；她早上从不接 Rustport House 的单 | |
| 第 1 天 15:00 | 信 `prologue`（改写） | Velma 提到他来借钱那天；钥匙、Unit 4B（14 Dockside Row）、Ruby；“过完第一夜，Ruby 有样东西给你”；Sorrel；*Kiss {kid} for me.*（她认识他的家人） | 沿用：道谢 / 问 Sorrel 是谁 |
| 第 2 天上午，接过第一个客人后 | 信（新，来自 Ruby） | *Something from V.* 附件是本子的照片。Ruby 的第一封信 | “她还说了什么？”（Ruby 信任 +）/ 只说谢谢 |
| 第 2 天 11:00 | 信 `sorrel-debt`（小改） | $1,500 改称 “this month's interest on Madame Rousseau's account”：暗示后面还有本金 | 沿用：付 / 不付 / 顶回去 |
| 第 3 天 10:00 | 信 `calloway`（沿用） | 约咖啡 | 沿用 |
| 见过 Calloway 18 小时后 | 信 `calloway-after`（改写） | 加一段：“Velma 留了笔记。找到了交给我，别读。” | |
| 读本子（Ruby 的信到后几小时） | 心里话（新） | *Twenty years of Rustport in Velma's handwriting.*…；如果 Calloway 问过文件：*Calloway asked about papers. I went back through the book.* | 设 `book-read` |
| 第一章最后一拍 | 心里话（新） | *Pages 41 to 48 are gone. Torn out neatly, close to the spine.* | 章节结束的钩子 |

家里照常：第 1 天的家用、第 3 天的晚饭电话。

## 4. 第二章 Torn Nets（约第 6–16 天）

**✔ 已写进配置（2026-12-20）。** 实际做法和下表的差别：
- **章节节奏**：必做目标是两个场所、声望 40、弄清 Velma 欠了 Sorrel 什么、弄清锈港怎么议论 Velma。最后一个就是结尾的头版
  `nina-front`：前三个都完成、第 16 天以后、本章至少过了 120 小时，早上 7–11 点登出。所以第二章最早第 16 天结束，玩得再快也不会漏掉中间的节拍。
- **Sorrel 的本金**：`sorrel-principal` 的三个回答是合伙、说没有本子、让我想想。`sorrel-nobook` / `sorrel-time` 是他的回信。第一章没付利息的走
  `sorrel-final`（$2,500 加上同一个要求）。**一次还清 $40,000 做成了人情**（关系图里的 `sorrel-payoff`，设 `principal-paid`），攒够钱随时可以还，
  他的回信是 *The debt was hers. The book is mine.*
- **他家的晚饭**（新，`sorrel-dinner`）：合伙以后他请你吃饭：自己去（设 `seen-sorrel`）、让 Ruby 去（Ruby 信任 −12，他小儿子坐在她旁边：*(We've met.)*）、不去。
- **合伙后又递了料**：`sorrel-betrayal` 会等到晚饭之后，或本章 130 小时。付不出 $5,000 就开战。
- **开战的两条路都能接到码头电话了**：先来信（`sorrel-war`），当晚 20–23 点再来电话。*First I write. Then I telephone. There is no third thing.*
- **Calloway**：问 *What do I get?* 会设 `calloway-bargain`，“提前通气”从信任 −10 降到 −4。给她几页要先读过本子。
- **Nina 的采访**有四个回答：见面（设 `seen-nina`）、让 Ruby 去（Ruby −6）、只打电话、不接受。`nina-velma` 在采访 72 小时后到，没采访就是第 12 天 10:00。
  拿明信片跟她换，会收到一份旧剪报（`nina-clipping`）。
- **Purdy** 第 9 天 15:00 来信，四个回答：当面卖（$8,000，设 `seen-purdy`）、放进储物柜卖（$8,000，人情少一些）、捅给 Nina、留着。
- **剧情订单** `that-client`（第 8 天以后，18–22 点）：署名 “S.”，$5,000，第二天 09:00，Rustport House 512 号房。接单 Ruby −25、士气 −15；拒绝 +15；不理 +7。
  问“他是谁”她不说，订单还在，仍要你决定。
- **那天早上**（`that-morning`）在拒绝之后的凌晨 2–5 点。不回她也会说完：*You're asleep. Good.*
- **Ferry Point 和那几页**：`ruby-ferry` 要信任 40，并且聊过那天早上（或 Nina 来过信、第 11 天以后）。`ruby-pages` 要信任 60。请她交出来：信任 70 就给，
  不够先说 *Not yet*，到 75 自己给。让她留着：+8，60 小时后给。逼她：−35、士气 −30，除非信任重新攒到 75，否则拿不到。
- **Danny** 的第二版有两个：拒绝过订单的是 `danny-silvio`；接过的是 `danny-silvio-booked`，你才知道那天早上把她送到了谁面前。
- **搜 4B**（新，2026-12-23）：不肯交本子、拖着他或开了战，本章 24 小时后 Ruby 发短信说 4B 被搜了，只少了外套里的名片（`ruby-4b`，设 `card-gone`）。
  条件是 `SORREL_SEARCHES`（`config/plot.ts`）。Ruby 不在了，就是你自己发现（`card-gone-alone`）。
- **家里**：要先丢了名片。儿子去托儿所是 `pickup-man`，在家带是 `playground-man`。当面受访过，妻子会看见 Herald 上那张“特别像你”的照片（`herald-photo`，怀疑 +）。
- **旧存档**：没回的旧提议和 Purdy 的竞选捐款会作废，换成新的信；采访原来的两个回答照样有效。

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

有自己的信任值（见第 8 节）。关键是顺序：**玩家得先再帮她一次，才会知道第一次。**

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| 第二章中段 | 剧情订单（新）`that-client` | 一个没留全名的客人出高价，指名要 Ruby，地点 Rustport House，早上。她只回一个字：*No.* | ① 拒绝（丢一大笔钱，Ruby 信任大涨）② 接单（钱到手，信任大跌）③ “他是谁？”（她不说，但不生气） |
| 拒绝之后，凌晨四点 | 短信（新）`that-morning` | 那天早上的第一版。最后一句：*(You made him disappear and nobody saw you do it. That's why I gave V your name.)* | 这是玩家第一次知道是她报的名字 |
| 读过本子，第二章中段 | 心里话（新） | *D., upriver, two hundred a month. Six years. Velma didn't do charity.* | |
| Ruby 信任 ≥ 40 | 信（新）`ruby-ferry` | *She didn't go to any beach. I drove her to Ferry Point at three in the morning. One bag.* | |
| Ruby 信任 ≥ 60，且上一封已到 | 信（新）`ruby-pages` | *She left these with me. She said give them to whoever deserves the place. I'm still deciding if that's you.* 她没说的是：她已经读过，也知道这几页能救谁 | ① 请她交给你（信任够就给）② 让她留着（信任 +，过几天她自己交给你）③ 逼她（信任大跌，士气大跌，她可能辞职） |
| 拿到那几页 | 心里话（新） | 反转：*R.C. Every month for six years. Sorrel's envelopes.* *Calloway doesn't want the book. She wants these eight pages gone.* | 设 `has-pages` |
| 拿到那几页的第二天 | 短信（新）`danny` | 那天早上的第二版。*My brother's name is Danny. Look at the first date on page 41.* | 设 `knows-danny` |
| 不肯交本子、拖着他或开战，本章 24 小时后 | 短信（新）`ruby-4b` | *Somebody was in 4B last night.* 每个抽屉、每条毛巾都翻过。*(Your coat's still on the door. The card in the pocket isn't.)* | 设 `card-gone`；问名片、问找没找到、问她好不好 |
| Ruby 辞职或被开除 | 心里话（新） | *Ruby's gone. So are pages 41 to 48.* 衣架上挂着一件外套，口袋里是他自己的 Nimbus 名片 | 设 `ruby-gone`，可选目标失败 |

没拿到那几页也能往下玩，只是第三章你**不知道** Calloway 是脏的：信她就可能变成 Fall Guy。没赢得 Ruby 信任的玩家只会
看到那件外套，“母女”会一直是最合理的猜测。

### 家里：网撒到了 Harbor Hill

| 触发 | 载体 | 内容 |
|---|---|---|
| 名片丢了（`card-gone`），本章 40 小时后，工作日傍晚 | 短信（新）`pickup-man` | *A man asked for you at pickup today. Said he's an old friend from Nimbus. Nice suit. Weird smile. He asked if I had a photo of you.* 怀疑 +。这个人就是 Silvio：主角那天早上远远见过他，听描述就认得；他没见过主角。玩家要到 Ruby 讲第二版时才对上 |
| 之后 | 心里话（新） | *Sorrel doesn't break windows on Harbor Hill. He doesn't need to.* |

### 第二章结尾

第 16 天前后（目标完成后），Herald 头版（**报纸**）：*WHERE IS VELMA ROUSSEAU?*：Nina 的报道让全城都知道本子存在，
而且在你手里。第三章开始。

## 5. 第三章 Pier Nine（约第 17–25 天）

**✔ 已写进配置（2026-12-20）。** 实际做法和下表的差别：
- **期限是真的**：章节有了 `deadline`（开始至少 96 小时后的第一个星期五，当天结束的午夜），条件 `{ deadline: n }` 表示“还剩不到 n 小时”，
  信里用 `{friday}` 写出是第几天。第二章最早第 16 天（星期六）结束，所以通常是第 22 天。
- **目标**多了一个必做的“星期五之前，把每个人的话都听完”，在最后期限前 30 小时完成（星期四 18:00），Crossroads 就在那时打开。
  Velma 和 Nina 是可选目标。
- **Sorrel 的信**（`sorrel-ultimatum`，本章 3 小时后）按你做过的事拼段落（邮件正文可以带条件，见 `MailPart`）：骗过他没有本子、给过 Calloway 几页、
  开过战、还清了债，都会被提起。`SORREL_KNOWS_HOME`（他或 Nina 见过你；或者他拿着名片，已经去过托儿所或游乐场）时最后一句是 *Gull Lane*，否则是 *Miss Tierney*。
  心里话分三种：见过脸的 `gull-lane`、只靠名片的 `gull-lane-card`（*A business card in a coat pocket was enough.*）、没找到的 `miss-tierney`。
  回一句“别把她/我家人扯进来”，他会回信：*I was not certain, and now I am.*
- **Calloway** 先打电话（`calloway-deal`，12 小时后）；没接到就来信（`calloway-offer`）。答应以后是 `calloway-terms`，里面的话按她信不信你、
  见没见过你而变，Ruby 顶罪的伏笔就在那里。说看过 41–48 页，来的是 `calloway-price`：可以要 Danny 的重审、要警察别来、或什么都不要。
  电话里没提那几页的，以后可以用人情 `calloway-pages` 补上（不会在关系图上提前剧透）。
- **Danny 的名字是 Velma 给的**：电话里提起那几页，或读到 `calloway-price` 并且知道 Danny 是谁，就会知道（`first-name`，设 `knows-debt`）。5 小时后 Ruby 来问
  （`ruby-asks`）。说实话：当场 −5，她当晚不上班，第二天回来 +25（`ruby-back`：*Thank you for being bad at it.*）。
- **第二枚硬币**（新，2026-12-23）：到 Velma 打电话时还不知道这件事的玩家（多半没拿到那几页，或信任不够），接到的是 `velma-dime`，
  不是 `velma-payphone`。第一枚硬币说的一样；第二枚：*I gave her Danny Tierney's. Ruby's brother.* 回答：为什么告诉我、你自己告诉她、挂掉。
  没接到或挂掉，`velma-boat` 里多一段写着同一件事（*so you can't decide you misheard*）。之后是心里话 `last-dime`（设 `knows-debt`、`knows-danny`），
  14 小时后 Ruby 来问（`ruby-asks-v`：*The man at my old kiosk at Ferry Point says a lady's been buying dimes.*），回答和效果同 `ruby-asks`。
  这样每个玩家都会走到那个问题：告诉她，还是像 Velma 一样替她决定。
- **Velma**：第 19 天以后的晚上从公用电话打来，接着是信 `velma-boat`，六个回答：亲自送、让 Ruby 送、（Ruby 已经知道才有）告诉 Ruby、告诉 Sorrel、告诉 Calloway、不回。
  亲自送是她唯一一次见到你（`patience`）。告诉 Sorrel：债减两万，报上一条空船（`sorrel-saltmarsh`），Ruby 问起那条船。告诉 Calloway：
  她有了证人，New Name 稳了。
- **声音**：星期三傍晚 Sorrel 亲自打电话（`sorrel-voice`），他小儿子认得你的声音。你可以回敬一句“告诉他，他父亲打电话来了”：Ruby 信任 +8，
  但 `silvio-knows` 会让码头那一夜变成 The Harbor。
- **两个女人见面**：妻子的 `bench` 和 Ruby 的 `bench-ruby`，都在 Blue Anchor，只聊天气。没讲过外套的事就不会发生。
- **星期五晚上** 23 点起，码头上真的有车、油桶、小火和三个人（场景 `pier-friday`），去不去都看得见。
- **没选就过了午夜**（第二次敲门，`sorrel-knock`，凌晨 1 点）：砸窗、热度 +、Sorrel 的出口关上；之后沿用码头电话。
- **第三次敲门**（新，2026-12-23）：第二次之后，码头电话打完（或期限过了 23 小时），心里话 `third-knock`：*There is no third thing.*
  *Sunday night.* 星期天过完还没选出口，就是 The Harbor 的变体 `waited`：*They were waiting in the back seat. Very polite. They asked me to drive.*
  （接了码头电话、答应去的，还是原来的结局。）以前沉默的玩家可以一直拖下去，现在最晚第 25 天结束。
- **最后一天**（新，2026-12-23）：选了出口、到它上演之前，总有人来反应（条件 `{ exit: id }`）：
  交给 Calloway → Sorrel 打电话（`sorrel-bird`）：*It sings to me once a month, on a Tuesday, for an envelope.* 她就是他的小鸟（心里话 `little-bird`）；
  交给 Nina → Calloway 打电话（`calloway-herald`），她局里没人会帮你；去码头、有那几页又知道 Danny → Ruby：*Pages 41 to 48 too?*（`ruby-pier`）；
  卖掉生意 → Ruby：*A man came by 4B with a tape measure.*（`ruby-sold`）；留着本子 → Sorrel 的信 `sorrel-keeps`（*Madame*，说要送花）；
  告诉她一切 → 妻子：*I have a feeling you're going to tell me something tonight.*（`wife-tonight`）。
- **旧存档**：停在演示版第三章（甚至它的 Crossroads）的存档，从当天开始真正的第三章；已经结束的故事保持原样。

题词：*Death knocks twice, but we let him wait*

**目标：** 听到 Sorrel 的条件 · 听到 Calloway 的交易 · 星期五前听完每个人 ·（可选）找到 Velma ·（可选）听 Nina 的提议
→ 全部完成后进入 **Crossroads**：决定本子的去向。

| 触发 | 载体 | 内容 | 选择 |
|---|---|---|---|
| 第三章开始 | 心里话（新） | *Now everyone knows.* | |
| 第三章开始 | 信（新）`sorrel-ultimatum`（第一次敲门） | *The book. Pier Nine, Friday, midnight. Or we discuss Gull Lane.* 没见过主角真人时，最后一句是 *Or we discuss Miss Tierney.*（第 1b 节） | 只是通知，选择在 Crossroads |
| 第三章 12 小时后，见过 Calloway | 电话 `calloway-deal`（改写） | 把本子交给她，她保你的名字不出现：*You have my word.* | ① 成交 ② 我不当线人 ③ **有 `has-pages` 才有**：*I've read pages 41 to 48, Rhea.* 她沉默很久，交易变成真的保护（设 `calloway-cornered`） |
| 第 19 天后 | 电话（新）`velma-payphone` | Ferry Point 码头边的公用电话：*I never left, sweetheart.* 她躲在 Saltmarsh 的船上，要 $15,000 才能真正走掉 | ① 给钱（她真的走了，以后的明信片来自真的海边；可以亲自送，也可以让 Ruby 送，见第 1b 节）② 告诉 Sorrel 她在哪（Sorrel 信任大涨，免掉一部分债；Velma 的下场只暗示）③ 告诉 Calloway（Velma 成了证人：作证路线更安全）④ 挂掉 ⑤ **有 `knows-debt` 才有**：*Did you ever tell Ruby?* 她不回答，只问：*Did she read them?* ⑥ **Ruby 已经知道才有**：告诉 Ruby 她在哪。Ruby 一个人去，天亮回来，只说一句 *She's thinner.* 谈了什么，永远不说 |
| 第 19 天后，还不知道是 Velma 交出了 Danny | 电话（新）`velma-dime`（代替 `velma-payphone`） | 同一个电话亭，两枚硬币。第二枚：*Six years ago Rhea Calloway needed a name for forty radios at Pier Nine. I gave her Danny Tierney's.* | ① 为什么告诉我 ② 你自己告诉她（*I never could.*）③ 挂掉。设 `knows-debt`，然后 Ruby 来问（`ruby-asks-v`） |
| 选了 *I've read pages 41 to 48*，并且 `knows-danny` | 同一通电话 | Calloway 反咬一口：*You think I picked that boy? Velma gave me his name. First one she ever gave me.* 设 `knows-debt` | 没有选择，只有沉默 |
| `knows-debt` 之后几小时 | 短信（新）`ruby-asks` | Ruby：*Did she say anything about V?* | ① 告诉她（信任最终 +，她当晚不接单，再不提 Velma）② *She asked how you are.*（谎话，信任 +，设 `lied-to-ruby`）③ *No.*（设 `lied-to-ruby`） |
| 读过 `nina-velma` | 信（新）`nina-offer` | 她要整本：*I'll run all of it.* 提醒你：最新几页里有你的名字，是 Velma 写的“继任者” | ① 先撕掉自己那页（像 Velma 一样；设 `tore-own-page`）② 不撕 |
| 留着 Purdy 那页 | 信（新）`purdy-bill` | 他的合法化法案差一票：用他那一页换他的票 | Going Legit 的前提 |
| 星期五午夜前还没选 | 第二次敲门 | Sorrel 动手：砸场所，热度 +；然后沿用码头电话（The Harbor） | |
| 第二次敲门之后 | 心里话（新）`third-knock` | *He wrote. He telephoned. There is no third thing.* 星期天过完还没选 → The Harbor（`waited`） | |

### 可选的新机制：Sorrel 买下房贷

如果第三章开始时房贷已经逾期，Sorrel 来信：*I've taken the liberty of acquiring your mortgage from Harbor Hill Savings & Loan.*
之后的房贷催缴信改由 Sorrel & Sons 发出，违约通知变成他的信。主线和家庭线在这里合成一条：交出本子，他就把房贷还给你。
需要新代码（换房贷的收款人），可以放到最后做。

## 6. Crossroads：本子的去向

**✔ 已写进配置（2026-12-20）。** 和下表的差别：
- 码头的出口在**星期五午夜**上演（`at: 'deadline'`），其他的照旧是第二天黄昏。期限一过它就关了。
- 去码头变成 The Harbor 的条件：否认过本子、当过线人、开过战、害他的人被捕、或 `silvio-knows`。开过战的也能去，只是回不来。
- 交给 Calloway 是 New Name 的条件：`calloway-cornered`、她信任 ≥ 50，或 Velma 是她的证人。
- 卖掉生意要 $100,000 现金且没和 Sorrel 开战；Going Legit 还要 Purdy 答应的那一票（`purdy-vote`，用他的页或 $10,000 竞选债换）。

题词沿用（Bridge）：*Every broken thing here learns to keep time*

出口的标签从“站谁一边”改成“本子给谁”。双面人生和末班车的出口不动。

| 出口 | 解锁条件（草案） | 结局 |
|---|---|---|
| 星期五去 Pier Nine，把本子交给 Sorrel | 没和 Sorrel 开战 | 当过线人（`informant`）或骗过他 → **The Harbor**；否则 → **& Sons**（新） |
| 交给 Calloway | 接了她的交易 | `calloway-cornered` 或她信任 ≥ 50 → **New Name**；否则见过你 → **Fall Guy**，没见过你 → 她交出去的是 Ruby（第 1b 节，新变体） |
| 交给 Nina | 读过 `nina-offer` | **The Whistleblower**（改写：The Rustport Ledger）；没撕自己那页 → 妻子从报纸上知道 |
| 留着，自己当下一个 Velma | 本子 + 那几页都在手里，3 个场所，现金 $60,000 | 热度 70 或被抓 2 次 → **Crown and Cuffs**；否则 → **The King of Rustport**（由 King of the City 改写） |
| 用 Purdy 那页换他的票 | 留着他那页，员工平均士气 70，3 个场所 | **Going Legit** |
| 把钥匙和本子交给 Ruby | Ruby 信任 ≥ 70，服务过 60 个客人 | **Passing the Keys**（她把那几页还给你，或烧掉） |
| 烧掉 | 总是可选 | **Lone Wolf**（改写：没人相信你真烧了） |
| 卖掉生意回家 | 沿用 | Clean Hands / The Second Phone |
| 告诉她一切 | 沿用 | Partners / Served |
| 末班车 | 沿用 | Walk Away |

### Danny 的下场

本子的去向同时决定 Ruby 哥哥的命运，所以每个出口都有了一个具体的代价。

| 出口 | Danny |
|---|---|
| 交给 Nina | 缺页见报，案子重审，他出来了 |
| 交给 Calloway | 她烧掉那八页，他坐满八年；`calloway-cornered` 时，可以拿他的重审当交易条件 |
| 交给 Sorrel · 烧掉 | 证据没了。Ruby 不怪你，也不再用括号说话 |
| 自己当下一个 Velma | 你留着那几页当保命符，Danny 还在里面。`lied-to-ruby` 时，你和 Velma 做了一模一样的事 |
| 把钥匙交给 Ruby | 不是赠送，是物归原主。她自己决定那几页怎么用 |

招牌：你的名字锈掉以后，底下露出 *RUBY*。Velma 原本打算把店给她，早就漆好了，后来才盖上你的名字（“it's only paint. The salt will have it rusting by spring”）。
最适合放在 Passing the Keys 的结局里。

## 7. 结局清单的变化

**✔ 已写进配置（2026-12-20）。** 结局可以有**变体**（`Ending.variants`）：同一个结局，按你的经历换掉文字、报纸、电脑画面和下场。现有的是
The Whistleblower 和 Passing the Keys（有那几页：Danny 回家）、The King of Rustport 和 Walk Away（没人见过你：报上是空白画像框）、
The Harbor（把本子带去的；第三次敲门后等到星期天过完的 `waited`）、Fall Guy（她没见过你：Ruby 顶罪）。每个结局最后都有“见过你的人”一行（`FACES`）。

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

大部分是数据（邮件、电话、心里话、短信、出口和结局）。要动代码的只有这些（还没做的：招牌模型、2、3）：

1. **Ruby 是剧情人物**（✔ 已做）：加进 `CHARACTERS`，有信任值，上关系图。信任随她受的待遇变（`config/plot.ts`
   `COMPANION_TRUST`）：初值 25；每天早上她士气 ≥ 70 时 +2，≤ 35 时 −3；奖金（或至少同样多的银行转账）+5；
   加分成 +2；降分成 −8；被警察带走 −5。阈值还没用 `npm run simulate` 调过。
   她还在不在用条件 `{ works: 'ruby' }` 判断（不是标志位）。
   （第 1a 节的新内容还需要：Unit 4B 的**招牌**模型。指名要 Ruby 的**剧情订单** ✔ 已做：`config/orders.ts`。短信支持多个联系人 ✔ 已做：`sim/chats.ts`。）
   （第 1b 节：所有见面的选择、`seen-*` 标志、结局末尾“见过你的人”一行 ✔ 都已做。）
2. **本子在 Casebook 里的一页**（可以后做）：先用日志和心里话表现，之后再做成能翻的本子，页上的名字随剧情解锁。
3. **Sorrel 买下房贷**（可选，见第 5 节）。
4. **出口的结局在星期五午夜上演** ✔ 已做：章节的 `deadline` 和出口的 `at`；结局的夜景也可以指定钟点（`Ending.hour`）。
5. **最后一天的条件** ✔ 已做（2026-12-23）：`{ exit: id }` 表示选了这个出口、还没上演；`{ deadline: n }` 的 n 可以是负数，表示期限已经过了至少 n 小时。

## 9. 顺手要修的不一致

- ✔ 结局里 Herald 的报道写 “Front Street”，Rustport 没有这条街；Unit 4B 在 14 Dockside Row。
- 家在 Harbor Hill，地图上没有这个区。Hillside（“Villas, hedges and long memories”）是富人区，不像背房贷的小家庭；
  Northgate（“Clerks, schools and Sunday lunches”）更像。待定：改区名，还是让 Harbor Hill 在地图外。
- ✔ `config/story.ts` 里的分节注释还是旧章名（The Keys / Sharks in the Harbor / Lumen Calling）。

## 10. 还没定的

- ✔ **漏洞**：没人知道主角是谁，Silvio 怎么找到托儿所？定为**名片**（2026-12-23，第 1b 节）：Sorrel 的人搜 4B，拿走了外套口袋里
  印着真名的名片。所以 Silvio 自称 “old friend from Nimbus”，还得要照片；名片没丢，家里就不会有人来。
- 第 1b 节：派 Ruby 去见人，一共几次、每次扣多少信任（第一次暂定 −6）；“见过你的人”要不要在关系图上也标出来。
- ✔ Ruby 知道真相后不会离开：歇一晚，回来，再不提 Velma（结局里她把明信片收在抽屉里，不看也不扔）。
- 妻子的名字（现在还是空着）。
- Lumen 和 Countess 以后作为第四章，还是做成另一个故事。

## 11. 建议的实现顺序

1. ✔ 第一章：改写已有邮件 + Ruby 的信 + 本子的心里话 + Ruby 成为剧情人物 + Ruby 的短信 + 外套 + 见 Calloway 的三种方式。
2. ✔ 第二章：Sorrel 的本金、Purdy 反转、Nina 的线、Ruby 的两段话、`pickup-man` 短信（差别见第 4 节）。
3. ✔ 第三章 + Crossroads 出口 + 结局改写；移除第三章的 Lumen 节拍；码头的出口在午夜上演（差别见第 5–7 节）。
4. 可选机制：Casebook 的本子、Sorrel 买下房贷、招牌模型。

每一步都用 story map（`tools/story-map.html`）检查标志位有人写、有人读，再进游戏从头玩一遍。
