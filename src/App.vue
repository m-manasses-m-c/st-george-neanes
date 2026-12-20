<template>
  <TooltipProvider :delay-duration="500" :skip-delay-duration="0">
    <router-view />
  </TooltipProvider>
  <div class="toaster-wrapper contents">
    <Toaster />
  </div>
</template>

<script setup lang="ts">
import { useTranslation } from 'i18next-vue';
import { onBeforeUnmount, onMounted } from 'vue';
import { toast } from 'vue-sonner';

import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useAppColorMode } from '@/composables/useAppColorMode';
import { EventBus } from '@/eventBus';
import type { UpdateAvailableArgs, UpdateErrorArgs } from '@/ipc/ipcChannels';
import { IpcMainChannels, IpcRendererChannels } from '@/ipc/ipcChannels';

const electronUpdateAvailableToastId = 'electron-update-available';
const electronUpdateDownloadingToastId = 'electron-update-downloading';
const electronUpdateDownloadedToastId = 'electron-update-downloaded';
const electronUpdateErrorToastId = 'electron-update-error';
const { t } = useTranslation();

useAppColorMode();

async function downloadElectronUpdate() {
  try {
    await window.ipcRenderer?.invoke(IpcRendererChannels.DownloadUpdate);
  } catch (error) {
    showElectronUpdateErrorToast({
      message:
        error instanceof Error
          ? error.message
          : t(($) => $.toast.update.downloadFailedDescription, {
              ns: 'toast',
            }),
    });
  }
}

async function restartToInstallElectronUpdate() {
  try {
    await window.ipcRenderer?.invoke(
      IpcRendererChannels.RestartToInstallUpdate,
    );
  } catch (error) {
    showElectronUpdateErrorToast({
      message:
        error instanceof Error
          ? error.message
          : t(($) => $.toast.update.restartFailedDescription, {
              ns: 'toast',
            }),
    });
  }
}

function showElectronUpdateAvailableToast(args?: UpdateAvailableArgs) {
  toast.info(
    t(($) => $.toast.update.available, { ns: 'toast' }),
    {
      id: electronUpdateAvailableToastId,
      duration: Infinity,
      description: args?.version
        ? t(($) => $.toast.update.versionAvailable, {
            ns: 'toast',
            version: args.version,
          })
        : undefined,
      action: {
        label: t(($) => $.toast.update.download, { ns: 'toast' }),
        onClick: () => {
          void downloadElectronUpdate();
        },
      },
      cancel: {
        label: t(($) => $.toast.update.later, { ns: 'toast' }),
      },
    },
  );
}

function showElectronUpdateDownloadingToast() {
  toast.loading(
    t(($) => $.toast.update.downloading, { ns: 'toast' }),
    {
      id: electronUpdateDownloadingToastId,
      duration: Infinity,
    },
  );
}

function showElectronUpdateDownloadedToast(args?: UpdateAvailableArgs) {
  toast.dismiss(electronUpdateDownloadingToastId);

  toast.success(
    t(($) => $.toast.update.downloaded, { ns: 'toast' }),
    {
      id: electronUpdateDownloadedToastId,
      duration: Infinity,
      description: args?.version
        ? t(($) => $.toast.update.versionReady, {
            ns: 'toast',
            version: args.version,
          })
        : undefined,
      action: {
        label: t(($) => $.toast.update.restartNow, { ns: 'toast' }),
        onClick: () => {
          void restartToInstallElectronUpdate();
        },
      },
      cancel: {
        label: t(($) => $.toast.update.later, { ns: 'toast' }),
      },
    },
  );
}

function showElectronUpdateErrorToast(args: UpdateErrorArgs) {
  toast.error(
    t(($) => $.toast.update.failed, { ns: 'toast' }),
    {
      id: electronUpdateErrorToastId,
      description: args.message,
    },
  );
}

if (navigator.serviceWorker) {
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      window.location.reload();
      refreshing = true;
    }
  });
}

const onElectronUpdateAvailable = (args?: UpdateAvailableArgs) =>
  showElectronUpdateAvailableToast(args);
const onElectronUpdateDownloadStarted = () =>
  showElectronUpdateDownloadingToast();
const onElectronUpdateDownloaded = (args?: UpdateAvailableArgs) =>
  showElectronUpdateDownloadedToast(args);
const onElectronUpdateError = (args?: UpdateErrorArgs) => {
  toast.dismiss(electronUpdateDownloadingToastId);
  showElectronUpdateErrorToast(
    args ?? {
      message: t(($) => $.toast.update.failedDescription, { ns: 'toast' }),
    },
  );
};

// The Android app downloads newer editors by itself. Tell it this one
// started fine, and offer to switch when a newer one is ready.
function onAndroidUpdateReady() {
  toast.success(
    t(($) => $.toast.update.downloaded, { ns: 'toast' }),
    {
      id: 'android-update-ready',
      duration: Infinity,
      action: {
        label: t(($) => $.toast.update.restartNow, { ns: 'toast' }),
        onClick: () => window.AndroidDocuments?.restart?.(),
      },
      cancel: {
        label: t(($) => $.toast.update.later, { ns: 'toast' }),
      },
    },
  );
}

onMounted(() => {
  window.AndroidDocuments?.ready?.();
  window.addEventListener('android-update-ready', onAndroidUpdateReady);

  if (window.ipcRenderer == null) {
    return;
  }

  EventBus.$on(IpcMainChannels.UpdateAvailable, onElectronUpdateAvailable);
  EventBus.$on(
    IpcMainChannels.UpdateDownloadStarted,
    onElectronUpdateDownloadStarted,
  );
  EventBus.$on(IpcMainChannels.UpdateDownloaded, onElectronUpdateDownloaded);
  EventBus.$on(IpcMainChannels.UpdateError, onElectronUpdateError);
});

onBeforeUnmount(() => {
  window.removeEventListener('android-update-ready', onAndroidUpdateReady);
  EventBus.$off(IpcMainChannels.UpdateAvailable, onElectronUpdateAvailable);
  EventBus.$off(
    IpcMainChannels.UpdateDownloadStarted,
    onElectronUpdateDownloadStarted,
  );
  EventBus.$off(IpcMainChannels.UpdateDownloaded, onElectronUpdateDownloaded);
  EventBus.$off(IpcMainChannels.UpdateError, onElectronUpdateError);
});
</script>

<style src="@/assets/app.css"></style>
