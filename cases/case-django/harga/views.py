from django.http import JsonResponse
def harga(request):
    total=int(request.POST['total']); persen=int(request.POST['persen']); opsi=request.POST['opsi']=='true'
    diskon=total*persen//100+(5000 if opsi else 0)
    LogHarga.objects.create(total=total, diskon=diskon)
    return JsonResponse({'total': total-diskon})
# urls: path('api/harga/', harga)
