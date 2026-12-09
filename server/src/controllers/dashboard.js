import { getDashboard } from '../services/dashboard.js';
import { send } from '../utils/http.js';

export async function dashboard(req, res) {
  return send(res, await getDashboard(req.organization._id));
}
