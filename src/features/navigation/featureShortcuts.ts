import aiAnalysisIcon from '../../../assets/ai-analysis-icon-transparent.png';
import caseIcon from '../../../assets/case-icon-transparent.png';
import linkIntelligenceIcon from '../../../assets/link-intelligence-icon-transparent.png';
import { reportRoutes, shortcuts } from './destinations';

const icons = new Map<string, string>([
  [reportRoutes.analysis, aiAnalysisIcon],
  [reportRoutes.link, linkIntelligenceIcon],
  [reportRoutes.case, caseIcon],
]);

export const featureShortcuts = shortcuts.flatMap(({ href, label }) => {
  const icon = icons.get(href);
  return icon ? [{ href, label: href === reportRoutes.case ? 'Case' : label, icon }] : [];
});
