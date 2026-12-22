<script setup lang="ts">
import { PhDownloadSimple, PhShareNetwork } from '@phosphor-icons/vue';
import { useTranslation } from 'i18next-vue';
import { toast } from 'vue-sonner';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { shareFile } from '@/services/ipc/shareFile';
import { downloadFile } from '@/utils/downloadFile';

// Browsers open the share sheet only right after a tap. Making the file can
// take longer than that, so it is offered here once it is ready.
const file = defineModel<File | null>('file', { required: true });
const { t } = useTranslation();

async function deliver(send: (file: File) => Promise<unknown>) {
  const ready = file.value!;
  file.value = null;
  try {
    await send(ready);
  } catch (error) {
    console.error(error);
    toast.error(t(($) => $.toolbar.phone.shareFailed, { ns: 'toolbar' }));
  }
}
</script>

<template>
  <Sheet :open="file !== null" @update:open="$event || (file = null)">
    <SheetContent
      side="bottom"
      class="phone-sheet-content"
      :aria-describedby="undefined"
    >
      <SheetHeader>
        <SheetTitle class="text-base">
          {{ $t(($) => $.toolbar.phone.fileReady, { ns: 'toolbar' }) }}
        </SheetTitle>
        <p class="text-sm break-words text-muted-foreground">
          {{ file?.name }}
        </p>
      </SheetHeader>
      <div class="flex flex-col gap-2 px-4 pb-4">
        <Button class="h-12" @click="deliver(shareFile)">
          <PhShareNetwork class="size-5" />
          {{ $t(($) => $.toolbar.phone.share, { ns: 'toolbar' }) }}
        </Button>
        <Button
          class="h-12"
          variant="outline"
          @click="deliver((ready) => downloadFile(ready.name, ready))"
        >
          <PhDownloadSimple class="size-5" />
          {{ $t(($) => $.toolbar.phone.saveToDevice, { ns: 'toolbar' }) }}
        </Button>
      </div>
    </SheetContent>
  </Sheet>
</template>
