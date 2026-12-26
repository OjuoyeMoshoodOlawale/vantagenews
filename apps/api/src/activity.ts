import { Controller, Get, UseGuards } from '@nestjs/common';
import { Admin, Staff } from './auth';
import { all } from './db';

// Account decisions, plus the latest review decision on each article.
@Controller('api/v1/admin/activity') @UseGuards(Staff, Admin)
export class ActivityController {
  @Get()
  list() {
    return all(`SELECT l.created_at at, a.full_name actor, l.action, t.full_name target
        FROM audit_logs l JOIN users a ON a.id = l.actor_id JOIN users t ON t.id = l.target_id
      UNION ALL SELECT x.reviewed_at, u.full_name, x.status, x.headline FROM articles x JOIN users u ON u.id = x.reviewed_by
      UNION ALL SELECT l.created_at, u.full_name, l.action, CONCAT(l.headline, ' (', l.reason, ')') FROM article_log l JOIN users u ON u.id = l.actor_id
      ORDER BY at DESC LIMIT 100`);
  }
}
