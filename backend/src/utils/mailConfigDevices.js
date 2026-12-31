function getCurrentConfigId(contract) {
  return String(contract?.mailConfig?.id || contract?.mailConfig?._id || '');
}

function getDeviceKey(contract, snapshot = null) {
  const serialNumber = String(snapshot?.serialNumber ?? contract?.data?.serialNumber ?? '').trim().toLocaleLowerCase();
  const imei = String(snapshot?.imei ?? contract?.data?.imei ?? '').trim().toLocaleLowerCase();
  if (serialNumber || imei) return `${serialNumber}|${imei}`;
  return `contract:${String(contract?._id || '')}`;
}

function isActiveDevice(contract) {
  const status = String(contract?.deviceStatus || '').trim().toLocaleLowerCase();
  return status === 'enroled' || status === 'pending unenrole';
}

export function getMailConfigDeviceSummary(configId, contracts) {
  const id = String(configId);
  const attachedDevices = new Set();
  const activeDevices = new Set();
  const historicalDevices = new Set();

  contracts.forEach((contract) => {
    const deviceKey = getDeviceKey(contract);
    const isAttached = getCurrentConfigId(contract) === id;
    const history = (contract.mailConfigHistory || []).filter(
      (entry) => String(entry.configId || '') === id,
    );

    if (isAttached && isActiveDevice(contract)) {
      attachedDevices.add(deviceKey);
      activeDevices.add(deviceKey);
    }
    if (isAttached) {
      historicalDevices.add(deviceKey);
    }
    history.forEach((entry) => historicalDevices.add(getDeviceKey(contract, entry)));
  });

  return {
    attachedDeviceCount: attachedDevices.size,
    activeDeviceCount: activeDevices.size,
    historicalDeviceCount: historicalDevices.size,
    status: activeDevices.size ? 'Active' : 'None',
  };
}

export function getMailConfigDeviceHistory(configId, contracts) {
  const id = String(configId);
  const historyByDevice = new Map();

  contracts.forEach((contract) => {
    const events = (contract.mailConfigHistory || [])
      .filter((entry) => String(entry.configId || '') === id)
      .sort((left, right) => new Date(left.linkedAt || 0) - new Date(right.linkedAt || 0));
    const current = getCurrentConfigId(contract) === id;
    if (!events.length && !current) return;

    const currentDeviceKey = getDeviceKey(contract);
    const entries = events.length ? events : [null];
    const historicalDeviceKeys = new Set();
    entries.forEach((event) => {
      const deviceKey = getDeviceKey(contract, event);
      historicalDeviceKeys.add(deviceKey);
      const isCurrentlyAttached = current
        && isActiveDevice(contract)
        && deviceKey === currentDeviceKey;
      const row = {
        key: deviceKey,
        contractId: String(contract._id || ''),
        contractNumber: event?.contractNumber || contract.contractNumber || '',
        deviceModel: event?.deviceModel ?? contract.data?.deviceModel ?? '',
        serialNumber: event?.serialNumber ?? contract.data?.serialNumber ?? '',
        imei: event?.imei ?? contract.data?.imei ?? '',
        deviceStatus: isCurrentlyAttached
          ? contract.deviceStatus
          : event?.deviceStatus || contract.deviceStatus || 'Unenrole',
        linkedAt: event?.linkedAt || contract.updatedAt || contract.createdAt || null,
        linkedBy: event?.linkedBy || '',
        isAttached: isCurrentlyAttached,
        eventCount: 1,
      };
      const previous = historyByDevice.get(deviceKey);
      if (!previous) {
        historyByDevice.set(deviceKey, row);
        return;
      }

      const eventCount = previous.eventCount + row.eventCount;
      const isAttached = previous.isAttached || row.isAttached;
      if ((row.isAttached && !previous.isAttached)
        || new Date(row.linkedAt || 0) > new Date(previous.linkedAt || 0)) {
        historyByDevice.set(deviceKey, {
          ...row,
          deviceStatus: isAttached && !row.isAttached ? previous.deviceStatus : row.deviceStatus,
          eventCount,
          isAttached,
        });
      } else {
        previous.eventCount = eventCount;
        if (row.isAttached) previous.deviceStatus = row.deviceStatus;
        previous.isAttached = isAttached;
      }
    });

    if (current && !historicalDeviceKeys.has(currentDeviceKey)) {
      const row = {
        key: currentDeviceKey,
        contractId: String(contract._id || ''),
        contractNumber: contract.contractNumber || '',
        deviceModel: contract.data?.deviceModel || '',
        serialNumber: contract.data?.serialNumber || '',
        imei: contract.data?.imei || '',
        deviceStatus: contract.deviceStatus || 'Unenrole',
        linkedAt: contract.mailConfig?.linkedAt || contract.updatedAt || contract.createdAt || null,
        linkedBy: contract.mailConfig?.linkedBy || '',
        isAttached: isActiveDevice(contract),
        eventCount: 1,
      };
      const previous = historyByDevice.get(currentDeviceKey);
      historyByDevice.set(currentDeviceKey, previous
        ? { ...row, eventCount: previous.eventCount + row.eventCount, isAttached: previous.isAttached || row.isAttached }
        : row);
    }
  });

  return [...historyByDevice.values()].sort((left, right) => (
    new Date(right.linkedAt || 0) - new Date(left.linkedAt || 0)
  ));
}
