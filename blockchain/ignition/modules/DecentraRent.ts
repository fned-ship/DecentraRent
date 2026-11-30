import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const SECONDS_PER_DAY = 24 * 60 * 60;

export default buildModule("DecentraRentModule", (m) => {
  const billingPeriod = m.getParameter("billingPeriod", 30 * SECONDS_PER_DAY);
  const gracePeriod = m.getParameter("gracePeriod", 3 * SECONDS_PER_DAY);
  const decentrarent = m.contract("DecentraRent", [billingPeriod, gracePeriod]);

  return { decentrarent };
});
