import { mean } from './stats.js';

/**
 * A deliberately simple funnel model. Every number here is an assumption you
 * should replace with real channel data after 30 days of posting.
 *
 *   members -> reach per post -> clicks -> purchases -> commission
 */
export function project(deals, cfg) {
  const h = cfg.human;
  const target = cfg.targetMonthly;
  const avgCommission = mean(deals.map((d) => d.metrics.commission));

  const reach = h.channelMembers * h.reachPerPost;
  const clicksPerPost = reach * h.clickRate;
  const salesPerPost = clicksPerPost * h.purchaseRate;
  const salesPerMonth = salesPerPost * h.postsPerDay * 30;
  const revenuePerMonth = salesPerMonth * avgCommission;

  const ordersNeeded = target / avgCommission;
  const postsNeeded = salesPerPost > 0 ? ordersNeeded / salesPerPost : Infinity;

  return {
    avgCommission,
    reach,
    clicksPerPost,
    salesPerPost,
    salesPerMonth,
    revenuePerMonth,
    ordersNeeded,
    postsNeededPerMonth: postsNeeded,
    monthsToTarget: revenuePerMonth > 0 ? target / revenuePerMonth : Infinity,
    assumptions: h,
  };
}

export function sensitivity(deals, cfg, memberLevels = [100, 300, 1000, 3000]) {
  const base = project(deals, cfg);
  return memberLevels.map((members) => {
    const factor = members / cfg.human.channelMembers;
    return { members, revenuePerMonth: base.revenuePerMonth * factor };
  });
}
