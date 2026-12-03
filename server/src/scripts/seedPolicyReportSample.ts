import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { PolicyRegister } from '../models/PolicyRegister.js';

const insurers: { name: string; branch: string }[] = [
  { name: 'Sri Lanka Insurance', branch: '' },
  { name: 'Fairfirst Insurance', branch: '' },
  { name: 'Continental Insurance', branch: '' },
  { name: 'HNB General Insurance', branch: '' },
  { name: 'LOLC General Insurance', branch: '' },
  { name: 'Allianz Insurance', branch: '' },
  { name: "People's Insurance", branch: '' },
  { name: 'Amana Takaful', branch: '' },
  { name: 'Sanasa General', branch: '' },
  { name: 'Orient Insurance', branch: '' },
  { name: 'MBSL Insurance', branch: '' },
  { name: 'Co-operative Insurance', branch: '' },
  { name: 'Ceylinco VIP', branch: 'MH' },
  { name: 'Ceylinco VIP', branch: 'BP' },
  { name: 'Ceylinco VIP', branch: 'MM' },
  { name: 'Ceylinco VIP', branch: 'BM' },
  { name: 'Ceylinco VIP', branch: 'MO' },
  { name: 'Ceylinco VIP', branch: 'HO' },
  { name: 'Ceylinco VIP', branch: 'WD' },
  { name: 'Ceylinco VIP', branch: 'PD' },
];

const products = ['Motor', 'Fire', 'Miscellaneous', 'Marine', 'Health'] as const;
const salesCodes = ['Savinu', 'Sampath', 'Susantha', 'Nirmala'] as const;
const statuses = ['new', 'ren', 'refund', 'additional'] as const;
const dates = [
  '2026-01-08', '2026-02-12', '2026-03-18', '2026-04-09', '2026-05-21',
  '2026-06-04', '2026-07-16', '2026-08-11', '2026-09-23', '2026-10-07',
  '2026-01-27', '2026-03-05', '2026-05-14', '2026-07-02', '2026-09-15',
  '2026-02-19', '2026-04-28', '2026-06-30', '2026-08-25', '2026-11-12',
];

function percent(amount: number, rate: number) {
  return Math.round((Math.round(amount * 100) * rate) / 100) / 100;
}

function day(value: string, plus = 0) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + plus);
  return date;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function sampleRows() {
  return dates.map((entry, index) => {
    const insurer = insurers[index];
    const product = products[index % products.length];
    const salesCode = salesCodes[Math.floor(index / products.length)];
    const motor = product === 'Motor';
    const netRate = motor ? 13 : 15;
    const otherRate = motor ? 5 : 7.5;
    const premiumNet = 25000 + index * 1500;
    const premiumRcc = index % 2 === 0 ? 2000 : 900;
    const premiumTc = index % 3 === 0 ? 800 : 400;
    const basicCommission = percent(premiumNet, netRate);
    const rccCommission = percent(premiumRcc, otherRate);
    const tcCommission = percent(premiumTc, otherRate);
    const number = pad(index + 1);
    return {
      entryDate: day(entry),
      riskDate: day(entry),
      renewalDate: day(entry, 365),
      debitNoteNo: `DN-TEST-${number}`,
      customerName: `Test Insured ${number}`,
      postalAddress: `${10 + index} Sample Lane, Colombo`,
      locationAddress: motor ? '' : `${index + 1} Sample Location, Colombo`,
      sumInsured: 1500000 + index * 100000,
      policyNumber: `UNB-TEST-${number}`,
      product,
      vehicleNumber: motor ? `WP TEST-${number}` : '',
      premiumNet,
      premiumRcc,
      premiumTc,
      premiumIncludingTax: premiumNet + premiumRcc + premiumTc + 1200,
      netCommissionRate: netRate,
      rccCommissionRate: otherRate,
      tcCommissionRate: otherRate,
      basicCommission,
      rccCommission,
      tcCommission,
      insuranceCompany: insurer.name,
      branch: insurer.branch,
      salesPerson: 'Sample Sales',
      agentCode: 'BR-TEST',
      special: statuses[index % statuses.length],
      telephone: `07720000${number}`,
      unSalesPerson: salesCode,
      commissionReference: `NIC${number}TEST`,
      commissionReceivedDate: day(entry, 10),
      commissionReceived: true,
      receivedExCommission: basicCommission,
      receivedRccCommission: rccCommission,
      receivedTcCommission: tcCommission,
      remarks: 'Sample row for incentive testing',
    };
  });
}

async function main() {
  await connectDb();
  const removed = await PolicyRegister.deleteMany({ policyNumber: /^UNB-TEST-/ });
  const rows = sampleRows();
  await PolicyRegister.insertMany(rows);
  console.log(`Removed ${removed.deletedCount} earlier policies. Added ${rows.length} sample policies.`);
  await mongoose.disconnect();
}

main().catch(async () => {
  console.error('Sample policies could not be replaced.');
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
