# 乐乐的成长星球

一个适合家庭使用的成长工作台：桌面端采用左侧导航、中间内容和右侧快捷操作/分析；手机端收纳导航并将操作面板放在当前内容之后。包含学习计划、兴趣探索、习惯打卡，以及可由家长管理的公开作品和活动档案。

## 本地预览

在项目目录运行：

```sh
python3 -m http.server 8000
```

然后访问 `http://localhost:8000`。未配置 Supabase 时，档案页面会显示首批静态示例，云端管理功能保持关闭。

## 数据和照片

- 未配置 Supabase 时，任务、兴趣记录和习惯打卡保存在当前浏览器的本地存储中，不会自动同步到其他设备。
- 配置 Supabase 后，学习计划、习惯逐日打卡、兴趣日志和迁移标记仅允许管理员邮箱白名单中的已登录用户访问；访客无法读取这些私密表。
- 首位管理员登录后，网站会将该浏览器已有的学习计划、习惯历史和兴趣累计数幂等迁移到云端，并保留浏览器本地副本。旧兴趣总数没有日期，因此仅作为历史基数，不会伪造每日趋势。
- Supabase 配置完成但未登录管理员时，私人成长数据会锁定，不会显示给访客。
- 清理浏览器网站数据会清除这台设备上的成长记录。
- `assets/` 中的照片是压缩副本，已移除拍摄日期、设备等元数据。
- 作品和活动照片发布在公开网页后可被任何人访问。新上传照片存放于 Supabase 的公开 bucket。
- 配置 Supabase 后才会按需加载固定版本且经过完整性校验的 Supabase 浏览器 SDK。

## 启用云端数据和档案管理

1. 创建 Supabase 项目，并在 Project Settings → API 中取得 **Project URL** 和 **publishable/anon key**。
2. 打开 `supabase-config.js`，填写 `url` 和 `anonKey`。此 anon/publishable key 会随网页公开；这是预期行为，**不要使用 `service_role` 或 secret key**。
3. 在 Supabase SQL Editor 中执行 `supabase/schema.sql`，建立档案表、私人成长数据表、管理员校验函数、RLS 策略和 `lele-archives` 图片 bucket。该文件可重复执行以更新策略。
4. 在 SQL Editor 中将你要用来登录的邮箱加入管理员名单（请替换为自己的邮箱）：

   ```sql
   insert into public.archive_admin_emails (email)
   values (lower(trim('your-email@example.com')));
   ```

5. 在 Authentication → URL Configuration 中，把 GitHub Pages 地址加入 Site URL / Redirect URLs：

   ```text
   https://danielqiuqiu.github.io/lele-growth-planet/
   ```

   本地调试时也允许 `http://localhost:8000/`。
6. 提交并推送 `supabase-config.js`。该文件只包含浏览器公开配置；页面上线后，点“家长管理”并通过管理员邮箱登录。
7. 首次管理员登录会自动迁移当前浏览器中的成长记录；确认状态显示“家庭云端已同步”后，再选择“导入首批档案”，将国庆手绘和围棋活动照片上传至 Supabase。之后可在线管理档案和成长数据。

Supabase 的行级安全策略会将私人成长数据的读写权限限制给邮箱白名单中的已登录管理员；访客仅能读取已发布的作品/活动档案和公开照片。图片仅允许白名单管理员上传/删除。迁移 SQL 中没有服务端密钥。请勿关闭 RLS，或把 service-role/secret key 放进网页、仓库或浏览器。

如果修改管理员邮箱，请通过 Supabase SQL Editor 更新 `archive_admin_emails` 表。更改数据库结构时，先检查并协调更新 `supabase/schema.sql` 和前端字段。

## 发布

本项目仍由 GitHub Pages 从 `main` 分支提供静态页面。Supabase 项目 URL 和 publishable/anon key 会公开，因此安全边界依赖数据库 RLS、管理员邮箱白名单和 Storage policies。
